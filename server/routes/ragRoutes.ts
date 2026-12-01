import { Router, Request, Response } from 'express';
import { RagAgent } from '../services/ragAgent';
import { vectorStore } from '../services/vectorStore';
import type { RagDocument } from '../core/types';

export const ragRouter = Router();

/**
 * POST /api/ai/rag/ingest
 * Ingest a study material into the RAG knowledge base
 */
ragRouter.post('/ingest', async (req: Request, res: Response) => {
  try {
    const { material, userId = 'anonymous' } = req.body;

    if (!material) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: 'Material is required.' },
      });
    }

    // Validate required fields
    if (!material.id || !material.name || !material.content) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: 'Material must have id, name, and content.' },
      });
    }

    // Create RagAgent with the configured embedding provider
    const ragAgent = RagAgent.createFromConfig();

    // Convert StudyMaterial to RagDocument
    const ragDocument: RagDocument = {
      id: material.id,
      userId: userId as string,
      materialId: material.id, // Using material.id as materialId for simplicity
      materialName: material.name,
      content: material.content,
      metadata: {
        source: 'study-material',
        type: material.type,
        mimeType: material.mimeType,
        ingestedAt: Date.now()
      },
      createdAt: Date.now()
    };

    // Delete existing chunks for this document to prevent duplicates
    await vectorStore.deleteDocument(material.id);

    // Ingest the document
    const chunkCount = await ragAgent.ingestDocument(ragDocument);

    res.json({ success: true, data: { documentId: material.id, chunkCount } });
  } catch (error: any) {
    console.error('[RagRoutes] Ingestion failed:', error);
    res.status(500).json({
      success: false,
      error: { code: 'INGESTION_ERROR', message: error.message || 'Failed to ingest material.' },
    });
  }
});

/**
 * GET /api/ai/rag/status
 * Check if a material is indexed in the RAG knowledge base
 */
ragRouter.get('/status', async (req: Request, res: Response) => {
  try {
    const { documentId } = req.query;

    if (!documentId || typeof documentId !== 'string') {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: 'documentId query parameter is required.' },
      });
    }

    const count = await vectorStore.getDocumentCountById(documentId as string);

    res.json({
      success: true,
      data: {
        indexed: count > 0,
        documentId,
        chunkCount: count
      }
    });
  } catch (error: any) {
    console.error('[RagRoutes] Status check failed:', error);
    res.status(500).json({
      success: false,
      error: { code: 'STATUS_ERROR', message: error.message || 'Failed to check status.' },
    });
  }
});

/**
 * POST /api/ai/rag/retrieve
 * Retrieve relevant chunks for a query (for testing/debugging)
 */
ragRouter.post('/retrieve', async (req: Request, res: Response) => {
  try {
    const { query, documentIds, topK = 5 } = req.body;

    if (!query || typeof query !== 'string') {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: 'query is required.' },
      });
    }

    // Create RagAgent with the configured embedding provider
    const ragAgent = RagAgent.createFromConfig();

    // Retrieve relevant context using RagAgent
    const searchResults = await ragAgent.retrieveContext({
      query,
      documentIds: documentIds as string[] | undefined,
      topK,
      similarityThreshold: 0.7, // Higher threshold for retrieval test
    });

    res.json({ success: true, data: searchResults });
  } catch (error: any) {
    console.error('[RagRoutes] Retrieval failed:', error);
    res.status(500).json({
      success: false,
      error: { code: 'RETRIEVAL_ERROR', message: error.message || 'Failed to retrieve context.' },
    });
  }
});