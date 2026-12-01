import { Router, Request, Response } from 'express';
import { answerService } from '../services/answerService';
import { imageService } from '../services/imageService';
import { pdfService } from '../services/pdfService';
import { quizService } from '../services/quizService';
import { sttService } from '../services/sttService';
import { ttsService } from '../services/ttsService';
import { searchService } from '../services/searchService';
import { taskRouter } from '../services/taskRouter';
import { RagAgent } from '../services/ragAgent';
import { config, getActiveProvidersSummary } from '../config/providers';
import type {
  TextGenerationRequest,
  ImageGenerationRequest,
  PdfSummaryRequest,
  QuizGenerationRequest,
  SttRequest,
  TtsRequest,
  SearchRequest,
  AttachmentPayload,
  RagChunk,
} from '../core/types';

export const aiRouter = Router();

/**
 * GET /api/ai/health
 * Returns service health and active provider registry summary
 */
aiRouter.get('/health', (req: Request, res: Response) => {
  res.json({
    success: true,
    status: 'online',
    timestamp: Date.now(),
    providers: getActiveProvidersSummary(),
  });
});

/**
 * POST /api/ai/route
 * Analyzes query intent and returns the appropriate service
 */
aiRouter.post('/route', (req: Request, res: Response) => {
  try {
    const { query, hasAttachment } = req.body;
    if (!query) {
      return res.status(400).json({
        success: false,
        error: { code: 'MISSING_QUERY', message: 'Query string is required.' },
      });
    }

    const decision = taskRouter.routeQuery(query, Boolean(hasAttachment));
    res.json({ success: true, data: decision });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: { code: 'ROUTER_ERROR', message: err.message || 'Routing failed.' },
    });
  }
});

/**
 * POST /api/ai/answer
 * Generates an answer or streams SSE chunks
 */
aiRouter.post('/answer', async (req: Request, res: Response) => {
  try {
    const request: TextGenerationRequest = req.body;

    console.log('[RAG DEBUG BACKEND] /api/ai/answer received request:', {
      documentIds: request.documentIds,
      ragEnabled: request.ragEnabled,
      question: request.question?.substring(0, 50)
    });

    if (!request.question || request.question.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: 'Question cannot be empty.' },
      });
    }

    // Initialize RAG agent if enabled
    let ragAgent: RagAgent | null = null;
    const ragEnabled = config.ragEnabled;

    if (ragEnabled && request.documentIds && request.documentIds.length > 0) {
      try {
        ragAgent = RagAgent.createFromConfig();
      } catch (error) {
        console.warn('[aiRoutes] Failed to initialize RAG agent:', error);
        // Continue without RAG
      }
    }

    // Process RAG if enabled and we have a RAG agent
    let finalRequest = request;
    if (ragEnabled && ragAgent) {
      try {
        // Check if we should use RAG for this question
        const shouldUseRag = ragAgent.shouldUseRag(request.question, true); // true means we have documents

        if (shouldUseRag) {
          console.log(`[aiRoutes] Using RAG for question: "${request.question.substring(0, 50)}..."`);

          // Retrieve relevant chunks
          const searchResults = await ragAgent.retrieveContext({
            query: request.question,
            documentIds: request.documentIds,
            topK: 3,
            similarityThreshold: 0.1, // Low threshold for testing with mock embeddings
          });

          console.log(`[RAG DEBUG RETRIEVAL] Requested documentIds:`, request.documentIds);
          console.log(`[RAG DEBUG RETRIEVAL] Retrieved chunk count:`, searchResults.chunks.length);

          // Log each retrieved chunk
          searchResults.chunks.forEach((chunk, index) => {
            console.log(`[RAG DEBUG RETRIEVAL] Chunk ${index}:`, {
              chunkId: chunk.id,
              documentId: chunk.documentId,
              similarity: 'not available in this path',
              contentPreview: chunk.content.substring(0, 100) + (chunk.content.length > 100 ? '...' : '')
            });
          });

          // If we found relevant chunks, create an attachment with the context
          if (searchResults.chunks.length > 0) {
            const contextContent = searchResults.chunks
              .map((chunk: RagChunk) => `[Source: ${chunk.metadata?.source || 'unknown'}] ${chunk.content}`)
              .join('\n\n---\n\n');

            // Create a new attachment with the RAG context
            const ragAttachment: AttachmentPayload = {
              name: 'Retrieved Context (RAG)',
              type: 'text',
              mimeType: 'text/plain',
              content: contextContent
            };

            // Create a new request with the RAG attachment
            finalRequest = {
              ...request,
              attachment: ragAttachment
            };

            console.log(`[aiRoutes] Added RAG context with ${searchResults.chunks.length} chunks`);
          } else {
            console.log(`[aiRoutes] RAG enabled but no relevant chunks found for question`);
          }
        } else {
          console.log(`[aiRoutes] RAG enabled but not using RAG for this question (heuristic decision)`);
        }
      } catch (ragError) {
        console.warn('[aiRoutes] RAG retrieval failed, continuing with original request:', ragError);
        // Continue with original request on RAG failure
      }
    } else if (!ragEnabled) {
      console.log('[aiRoutes] RAG is disabled');
    } else if (!request.documentIds || request.documentIds.length === 0) {
      console.log('[aiRoutes] RAG enabled but no document IDs provided');
    }

    // Check if client requested streaming (default: true for chat responsiveness)
    const wantsStream = request.stream !== false;

    if (wantsStream) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const controller = new AbortController();
      res.on('close', () => {
        if (!res.writableEnded) {
          controller.abort();
        }
      });

      try {
        const result = await answerService.streamAnswer(
          finalRequest,
          (chunkText: string) => {
            res.write(`data: ${JSON.stringify({ text: chunkText })}\n\n`);
          },
          controller.signal
        );

        res.write(`data: [DONE]\n\n`);
        res.end();
      } catch (streamErr: any) {
        res.write(`data: ${JSON.stringify({ error: { message: streamErr.message } })}\n\n`);
        res.end();
      }
    } else {
      const result = await answerService.generateAnswer(finalRequest);
      res.json({ success: true, data: result });
    }
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: {
        code: 'ANSWER_SERVICE_ERROR',
        message: err.message || 'Failed to generate answer.',
      },
    });
  }
});

/**
 * POST /api/ai/image
 * Generates educational diagrams or illustrations
 */
aiRouter.post('/image', async (req: Request, res: Response) => {
  try {
    const request: ImageGenerationRequest = req.body;

    if (!request.prompt || request.prompt.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: 'Image prompt is required.' },
      });
    }

    const result = await imageService.generateImage(request);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: {
        code: 'IMAGE_SERVICE_ERROR',
        message: err.message || 'Failed to generate image.',
      },
    });
  }
});

/**
 * POST /api/ai/pdf/summarize
 * Summarizes an uploaded document
 */
aiRouter.post('/pdf/summarize', async (req: Request, res: Response) => {
  try {
    const request: PdfSummaryRequest = req.body;

    if (!request.materialName) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: 'materialName is required.' },
      });
    }

    const result = await pdfService.summarizePdf(request);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: {
        code: 'PDF_SERVICE_ERROR',
        message: err.message || 'Failed to summarize document.',
      },
    });
  }
});

/**
 * POST /api/ai/pdf/ask
 * Answers questions about an uploaded document
 */
aiRouter.post('/pdf/ask', async (req: Request, res: Response) => {
  try {
    const { question, documentContent } = req.body;
    if (!question || !documentContent) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: 'question and documentContent are required.' },
      });
    }

    const answer = await pdfService.askPdf(question, documentContent);
    res.json({ success: true, data: { answer } });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: { code: 'PDF_ASK_ERROR', message: err.message || 'Failed to answer from document.' },
    });
  }
});

/**
 * POST /api/ai/quiz
 * Generates an interactive structured quiz
 */
aiRouter.post('/quiz', async (req: Request, res: Response) => {
  try {
    const request: QuizGenerationRequest = req.body;
    const result = await quizService.generateQuiz(request);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: {
        code: 'QUIZ_SERVICE_ERROR',
        message: err.message || 'Failed to generate quiz.',
      },
    });
  }
});

/**
 * POST /api/ai/speech-to-text
 * Transcribes audio recording
 */
aiRouter.post('/speech-to-text', async (req: Request, res: Response) => {
  try {
    const request: SttRequest = req.body;
    const result = await sttService.transcribe(request);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: {
        code: 'STT_SERVICE_ERROR',
        message: err.message || 'Failed to transcribe audio.',
      },
    });
  }
});

/**
 * POST /api/ai/text-to-speech
 * Synthesizes voice audio for StudyAI answers
 */
aiRouter.post('/text-to-speech', async (req: Request, res: Response) => {
  try {
    const request: TtsRequest = req.body;
    if (!request.text) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: 'Text is required for TTS synthesis.' },
      });
    }

    const result = await ttsService.synthesize(request);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: {
        code: 'TTS_SERVICE_ERROR',
        message: err.message || 'Failed to synthesize speech.',
      },
    });
  }
});

/**
 * POST /api/ai/search
 * Executes web search and returns educational references
 */
aiRouter.post('/search', async (req: Request, res: Response) => {
  try {
    const request: SearchRequest = req.body;
    if (!request.query || request.query.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: 'Search query is required.' },
      });
    }

    const result = await searchService.search(request);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SEARCH_SERVICE_ERROR',
        message: err.message || 'Failed to execute web search.',
      },
    });
  }
});
