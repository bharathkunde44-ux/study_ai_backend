import type { IEmbeddingProvider, EmbeddingRequest, EmbeddingResult } from '../../core/types';

export class MockEmbeddingProvider implements IEmbeddingProvider {
  name = 'mock';

  isAvailable(): boolean {
    return true;
  }

  async embed(request: EmbeddingRequest): Promise<EmbeddingResult> {
    // Deterministic mock: hash each string to a fixed-size vector
    const embeddings = request.texts.map(text => this.stringToVector(text));
    return {
      embeddings,
      provider: 'mock',
      model: 'deterministic-hash-embedding-v1',
    };
  }

  private stringToVector(text: string): number[] {
    // Simple hash function to generate a fixed-size vector (e.g., 384 dimensions)
    const size = 384;
    const vector = new Array(size).fill(0);
    let hash = 0;
    for (let i = 0; i < text.length; i++) {
      hash = ((hash << 5) - hash) + text.charCodeAt(i);
      hash = hash & hash; // Convert to 32-bit integer
    }
    // Use the hash to seed a deterministic pseudo-random generator
    for (let i = 0; i < size; i++) {
      // Xorshift algorithm for deterministic randomness
      hash ^= hash << 13;
      hash ^= hash >> 17;
      hash ^= hash << 5;
      // Normalize to [0, 1)
      vector[i] = (hash & 0x7fffffff) / 0x7fffffff;
    }
    return vector;
  }
}