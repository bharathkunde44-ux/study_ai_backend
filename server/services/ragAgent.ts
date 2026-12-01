import type { IEmbeddingProvider, EmbeddingRequest, EmbeddingResult, RagDocument, RagChunk, RagRetrieveRequest, RagRetrieveResult, AttachmentPayload } from '../core/types';
import { vectorStore } from './vectorStore';
import { chunkText } from '../utils/chunkText';
import { config } from '../config/providers';
import { MockEmbeddingProvider } from '../providers/embed/mockEmbeddingProvider';
import { GeminiEmbeddingProvider } from '../providers/embed/geminiEmbeddingProvider';

export class RagAgent {
  private embeddingProvider: IEmbeddingProvider;

  constructor(embeddingProvider: IEmbeddingProvider) {
    this.embeddingProvider = embeddingProvider;
  }

  /**
   * Ingest a document: chunk it, embed chunks, store in vector store
   */
  async ingestDocument(document: RagDocument): Promise<number> {
    try {
      console.log(`[RAG DEBUG INGEST] Starting ingestion for document:`, {
        documentId: document.id,
        materialName: document.materialName,
        contentLength: document.content.length
      });

      // 1. Chunk the document
      const chunks = chunkText(document.content);
      console.log(`[RAG DEBUG INGEST] Document split into ${chunks.length} chunks`);

      // 2. Embed the chunks
      const embedRequest: EmbeddingRequest = { texts: chunks };
      const embedResult: EmbeddingResult = await this.embeddingProvider.embed(embedRequest);

      // 3. Create RagChunk objects
      const ragChunks: RagChunk[] = chunks.map((content, index) => {
        const chunk = {
          id: `chunk_${document.id}_${index}`,
          documentId: document.id,
          chunkIndex: index as number,
          content,
          embedding: embedResult.embeddings[index],
          metadata: {
            source: 'rag-agent',
            ingestedAt: Date.now()
          }
        };
        console.log(`[RAG DEBUG INGEST] Created chunk ${index}:`, {
          chunkId: chunk.id,
          documentId: chunk.documentId,
          chunkIndex: chunk.chunkIndex,
          contentPreview: chunk.content.substring(0, 100) + (chunk.content.length > 100 ? '...' : '')
        });
        return chunk;
      });

      // 4. Store in vector store
      console.log(`[RAG DEBUG INGEST] Storing ${ragChunks.length} chunks to vector store`);
      await vectorStore.upsertChunks(ragChunks);

      console.log(`[RAG DEBUG INGEST] Ingestion complete for document ${document.id}`);
      return ragChunks.length;
    } catch (error) {
      console.error('[RagAgent] Failed to ingest document:', error);
      throw error;
    }
  }

  /**
   * Retrieve relevant chunks for a query
   */
  async retrieveContext(request: RagRetrieveRequest): Promise<RagRetrieveResult> {
    try {
      console.log(`[RAG DEBUG RAGAGENT] retrieveContext called with:`, {
        query: request.query.substring(0, 50),
        documentIds: request.documentIds,
        topK: request.topK,
        similarityThreshold: request.similarityThreshold
      });

      // 1. Embed the query
      const embedRequest: EmbeddingRequest = { texts: [request.query] };
      const embedResult: EmbeddingResult = await this.embeddingProvider.embed(embedRequest);
      const queryEmbedding = embedResult.embeddings[0];

      // 2. Search vector store with the query embedding
      const result = await vectorStore.search({
        ...request,
        queryEmbedding: queryEmbedding
      });

      console.log(`[RAG DEBUG RAGAGENT] retrieveContext returning:`, {
        chunkCount: result.chunks.length,
        query: result.query.substring(0, 50),
        provider: result.provider
      });
      result.chunks.forEach((chunk, index) => {
        console.log(`[RAG DEBUG RAGAGENT] Returned chunk ${index}:`, {
          chunkId: chunk.id,
          documentId: chunk.documentId,
          contentPreview: chunk.content.substring(0, 100) + (chunk.content.length > 100 ? '...' : '')
        });
      });

      return result;
    } catch (error) {
      console.error('[RagAgent] Failed to retrieve context:', error);
      // Return empty result on failure to allow graceful degradation
      return {
        chunks: [],
        query: request.query,
        provider: this.embeddingProvider.name
      };
    }
  }

  /**
   * Internal method to retrieve with pre-computed embedding
   */
  private async retrieveWithEmbedding(request: RagRetrieveRequest & { embedding: number[] }): Promise<RagRetrieveResult> {
    // Delegate to vectorStore but we need to modify its interface
    // For now, let's check if we can extend it or create a wrapper

    // Temporary solution: create a simple search that works with our current vectorStore
    // In a real implementation, we'd want the vectorStore to handle the embedding internally

    // For MVP, let's return empty and note that vectorStore needs enhancement
    console.warn('[RagAgent] Vector store search with embedding not fully implemented yet');
    return {
      chunks: [],
      query: request.query,
      provider: this.embeddingProvider.name
    };
  }

  /**
   * Check if RAG is enabled via configuration
   */
  static isEnabled(): boolean {
    return config.ragEnabled;
  }

  /**
   * Create a RagAgent instance based on configuration
   */
  static createFromConfig(): RagAgent {
    const providerName = (config.embeddingProvider || 'mock').toLowerCase();

    if (providerName === 'gemini' && config.geminiApiKey) {
      const model = config.embeddingModel || 'gemini-embedding-001';
      return new RagAgent(new GeminiEmbeddingProvider(config.geminiApiKey, model, 384));
    }

    return new RagAgent(new MockEmbeddingProvider());
  }

  /**
   * Check if a document is already indexed in the vector store
   */
  async isDocumentIndexed(documentId: string): Promise<boolean> {
    const count = await vectorStore.getDocumentCountById(documentId);
    return count > 0;
  }

  /**
   * Determine if RAG should be used for a given question
   * Simple heuristic: if we have indexed documents and the question seems factual
   */
  shouldUseRag(question: string, hasDocuments: boolean): boolean {
    if (!hasDocuments) return false;
    if (!RagAgent.isEnabled()) return false;

    // Simple keyword-based detection (can be enhanced)
    const lowerQuestion = question.toLowerCase();
    const ragKeywords = ['what', 'how', 'why', 'when', 'where', 'explain', 'describe', 'tell me about'];
    const hasRagKeyword = ragKeywords.some(keyword => lowerQuestion.includes(keyword));

    // Avoid RAG for obvious non-factual questions
    const skipKeywords = ['draw', 'create', 'generate', 'search', 'read aloud'];
    const shouldSkip = skipKeywords.some(keyword => lowerQuestion.startsWith(keyword));

    return hasRagKeyword && !shouldSkip;
  }
}

// Factory function for easy creation
export function createRagAgent(embeddingProvider: IEmbeddingProvider): RagAgent {
  return new RagAgent(embeddingProvider);
}