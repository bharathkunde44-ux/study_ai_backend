import type { ISttProvider, SttRequest, SttResult } from '../core/types';
import { config } from '../config/providers';
import { GroqSttProvider } from '../providers/stt/groqSttProvider';
import { MockSttProvider } from '../providers/stt/mockSttProvider';

export class SttService {
  private primaryProvider: ISttProvider;
  private fallbackProvider: ISttProvider;

  constructor() {
    this.fallbackProvider = new MockSttProvider();
    this.primaryProvider = this.resolveProvider(config.sttProvider);
  }

  private resolveProvider(providerName: string): ISttProvider {
    switch (providerName.toLowerCase()) {
      case 'groq':
        if (config.groqApiKey) {
          return new GroqSttProvider(config.groqApiKey);
        }
        console.warn('[SttService] GROQ_API_KEY missing, using mock fallback.');
        return this.fallbackProvider;
      case 'mock':
      default:
        return this.fallbackProvider;
    }
  }

  public getActiveProviderName(): string {
    return this.primaryProvider.name;
  }

  async transcribe(request: SttRequest): Promise<SttResult> {
    try {
      if (this.primaryProvider.isAvailable()) {
        return await this.primaryProvider.transcribe(request);
      }
    } catch (err) {
      console.warn(`[SttService] Primary provider failed:`, err);
    }

    return await this.fallbackProvider.transcribe(request);
  }
}

export const sttService = new SttService();
