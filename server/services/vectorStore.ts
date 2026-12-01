import type { RagDocument, RagChunk, RagRetrieveRequest, RagRetrieveResult } from '../core/types';
import { supabaseServer as supabase, isSupabaseConfigured } from './supabaseServer';

export class VectorStore {
  private tableName = 'study_document_chunks';

  // In-memory fallback for development/testing when Supabase is not configured
  private memoryStore: Map<string, RagChunk> = new Map();

  async initialize(): Promise<void> {
    // Table creation should be handled via migrations
    // This method exists for any runtime initialization if needed
    if (!isSupabaseConfigured()) {
      console.info('[VectorStore] Supabase not configured, using in-memory store');
    }
  }

  async upsertDocument(document: RagDocument): Promise<void> {
    if (isSupabaseConfigured()) {
      await this.upsertDocumentSupabase(document);
    } else {
      await this.upsertDocumentMemory(document);
    }
  }

  private async upsertDocumentSupabase(document: RagDocument): Promise<void> {
    // Note: Actual chunk upserting happens in upsertChunks
    // This is just for document-level tracking if needed
    const { data, error } = await supabase
      .from('study_documents') // We might need this table for document metadata
      .upsert({
        id: document.id,
        user_id: document.userId,
        material_id: document.materialId,
        material_name: document.materialName,
        content: document.content,
        metadata: document.metadata,
        created_at: new Date(document.createdAt).toISOString(),
      });

    if (error) {
      console.error('[VectorStore] Failed to upsert document:', error);
      throw error;
    }
  }

  private async upsertDocumentMemory(document: RagDocument): Promise<void> {
    // For memory store, we don't need to store the document separately
    // Chunks will reference it by documentId
    // Could store in a separate map if needed for document-level queries
  }

  async upsertChunks(chunks: RagChunk[]): Promise<void> {
    if (isSupabaseConfigured()) {
      await this.upsertChunksSupabase(chunks);
    } else {
      await this.upsertChunksMemory(chunks);
    }
  }

  private async upsertChunksSupabase(chunks: RagChunk[]): Promise<void> {
    if (chunks.length === 0) return;

    const records = chunks.map(chunk => ({
      id: chunk.id,
      document_id: chunk.documentId,
      chunk_index: chunk.chunkIndex,
      content: chunk.content,
      // Supabase pgvector expects the embedding as an array
      embedding: chunk.embedding,
      metadata: chunk.metadata,
      created_at: new Date().toISOString(), // Using current time for chunk creation
    }));

    const { data, error } = await supabase
      .from(this.tableName)
      .upsert(records, { onConflict: 'id' });

    if (error) {
      console.error('[VectorStore] Failed to upsert chunks:', error);
      throw error;
    }
  }

  private async upsertChunksMemory(chunks: RagChunk[]): Promise<void> {
    for (const chunk of chunks) {
      console.log(`[VECTOR STORE UPSERT] Storing chunk with id: ${chunk.id}, documentId: ${chunk.documentId}`);
      this.memoryStore.set(chunk.id, chunk);
    }
  }

  async search(request: RagRetrieveRequest & { queryEmbedding: number[] }): Promise<RagRetrieveResult> {
    if (isSupabaseConfigured()) {
      return await this.searchSupabase(request);
    } else {
      return await this.searchMemory(request);
    }
  }

  private async searchSupabase(request: RagRetrieveRequest & { queryEmbedding: number[] }): Promise<RagRetrieveResult> {
    const { query, documentIds, topK = 5, similarityThreshold = 0.7, queryEmbedding } = request;

    // Use Supabase RPC for vector similarity search if available
    // For now, we'll do a basic approach - in production you'd want to use match_vectors RPC
    let queryBuilder = supabase.from(this.tableName)
      .select('id, document_id, chunk_index, content, metadata, embedding')
      .order('created_at', { ascending: false });

    if (documentIds != null) {
      queryBuilder = queryBuilder.in('document_id', documentIds);
    }

    // Limit to a reasonable number for client-side filtering
    // In a real implementation with pgvector, you'd use the vector operators directly in the query
    const { data, error } = await queryBuilder.limit(100);

    if (error) {
      console.error('[VectorStore] Search failed:', error);
      throw error;
    }

    // Client-side similarity calculation (not efficient for large datasets)
    // This is a placeholder - in production, use pgvector operators like <=> or <#>
    const scoredChunks = data
      .map(row => {
        const similarity = this.cosineSimilarity(
          queryEmbedding,
          row.embedding
        );
        return {
          ...row,
          similarity
        };
      })
      .filter(chunk => chunk.similarity >= similarityThreshold)
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, topK)
      .map(chunk => ({
        id: chunk.id,
        documentId: chunk.document_id,
        chunkIndex: chunk.chunk_index,
        content: chunk.content,
        embedding: chunk.embedding,
        metadata: chunk.metadata
      }));

    return {
      chunks: scoredChunks as RagChunk[],
      query,
      provider: 'supabase' // Indicates we used Supabase for storage
    };
  }

  private async searchMemory(request: RagRetrieveRequest & { queryEmbedding: number[] }): Promise<RagRetrieveResult> {
    const { query, documentIds, topK = 5, similarityThreshold = 0.7, queryEmbedding } = request;

    const allChunks = Array.from(this.memoryStore.values());

    // Handle documentIds: null/undefined = no filter (all chunks), [] = zero chunks, non-empty = filter by inclusion
    let filteredChunks: RagChunk[];
    if (documentIds == null) {
      // null or undefined: no filter, return all chunks
      filteredChunks = allChunks;
    } else if (Array.isArray(documentIds) && documentIds.length === 0) {
      // empty array: explicitly no documents selected -> zero chunks
      return {
        chunks: [],
        query,
        provider: 'mock'
      };
    } else {
      // non-empty array: filter to include only matching document IDs
      filteredChunks = allChunks.filter(chunk => documentIds.includes(chunk.documentId));
    }

    const scoredChunks = filteredChunks
      .map(chunk => {
        const similarity = this.cosineSimilarity(
          queryEmbedding,
          chunk.embedding
        );
        return {
          ...chunk,
          similarity
        };
      })
      .filter(chunk => chunk.similarity >= similarityThreshold)
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, topK);

    return {
      chunks: scoredChunks,
      query,
      provider: 'mock'
    };
  }

  private cosineSimilarity(vecA: number[], vecB: number[]): number {
    if (vecA.length !== vecB.length) {
      throw new Error('Vectors must be of equal length');
    }

    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < vecA.length; i++) {
      dotProduct += vecA[i] * vecB[i];
      normA += vecA[i] * vecA[i];
      normB += vecB[i] * vecB[i];
    }

    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
  }

  async deleteDocument(documentId: string): Promise<void> {
    if (isSupabaseConfigured()) {
      const { error } = await supabase
        .from(this.tableName)
        .delete()
        .eq('document_id', documentId);

      if (error) {
        console.error('[VectorStore] Failed to delete document chunks:', error);
        throw error;
      }
    } else {
      // Remove from memory store
      for (const [id, chunk] of this.memoryStore.entries()) {
        if (chunk.documentId === documentId) {
          this.memoryStore.delete(id);
        }
      }
    }
  }

  async getDocumentCount(): Promise<number> {
    if (isSupabaseConfigured()) {
      const { count, error } = await supabase
        .from(this.tableName)
        .select('id', { count: 'exact', head: true });

      if (error) {
        console.error('[VectorStore] Failed to get document count:', error);
        throw error;
      }

      return count ?? 0;
    } else {
      // Count unique documents in memory store
      const documentIds = new Set();
      for (const chunk of this.memoryStore.values()) {
        documentIds.add(chunk.documentId);
      }
      return documentIds.size;
    }
  }

  async getDocumentCountById(documentId: string): Promise<number> {
    if (isSupabaseConfigured()) {
      const { count, error } = await supabase
        .from(this.tableName)
        .select('id', { count: 'exact', head: true })
        .eq('document_id', documentId);

      if (error) {
        console.error('[VectorStore] Failed to get document count by ID:', error);
        throw error;
      }

      return count ?? 0;
    } else {
      // Count chunks for specific document in memory store
      let count = 0;
      for (const chunk of this.memoryStore.values()) {
        if (chunk.documentId === documentId) {
          count++;
        }
      }
      return count;
    }
  }
}

export const vectorStore = new VectorStore();