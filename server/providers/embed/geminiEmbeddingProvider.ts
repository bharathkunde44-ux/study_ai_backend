import type { IEmbeddingProvider, EmbeddingRequest, EmbeddingResult } from '../../core/types';

export class GeminiEmbeddingProvider implements IEmbeddingProvider {
  name = 'gemini';
  private apiKey: string;
  private model: string;
  private outputDimensionality: number;

  constructor(
    apiKey: string,
    model: string = 'gemini-embedding-001',
    outputDimensionality: number = 384
  ) {
    this.apiKey = apiKey;
    this.model = model;
    this.outputDimensionality = outputDimensionality;
  }

  isAvailable(): boolean {
    return Boolean(this.apiKey && this.apiKey.trim().length > 0);
  }

  async embed(request: EmbeddingRequest): Promise<EmbeddingResult> {
    if (!this.isAvailable()) {
      throw new Error('[GeminiEmbeddingProvider] Missing GEMINI_API_KEY.');
    }

    if (!request.texts || request.texts.length === 0) {
      return {
        embeddings: [],
        provider: 'gemini',
        model: this.model,
      };
    }

    // Single text embedding
    if (request.texts.length === 1) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:embedContent?key=${this.apiKey}`;
      const payload = {
        model: `models/${this.model}`,
        content: {
          parts: [{ text: request.texts[0] }],
        },
        outputDimensionality: this.outputDimensionality,
      };

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(
          `[GeminiEmbeddingProvider] Single embed failed (${response.status}): ${
            errorData.error?.message || response.statusText
          }`
        );
      }

      const data = await response.json();
      return {
        embeddings: [data.embedding.values],
        provider: 'gemini',
        model: this.model,
      };
    }

    // Batch text embeddings
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:batchEmbedContents?key=${this.apiKey}`;
    const requests = request.texts.map((text) => ({
      model: `models/${this.model}`,
      content: {
        parts: [{ text }],
      },
      outputDimensionality: this.outputDimensionality,
    }));

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(
        `[GeminiEmbeddingProvider] Batch embed failed (${response.status}): ${
          errorData.error?.message || response.statusText
        }`
      );
    }

    const data = await response.json();
    const embeddings = (data.embeddings || []).map((e: any) => e.values);

    return {
      embeddings,
      provider: 'gemini',
      model: this.model,
    };
  }
}
