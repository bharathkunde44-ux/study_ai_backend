import type { ITtsProvider, TtsRequest, TtsResult } from '../core/types';
import { config } from '../config/providers';
import { EdgeTtsProvider } from '../providers/tts/edgeTtsProvider';
import { MockTtsProvider } from '../providers/tts/mockTtsProvider';

export class TtsService {
  private primaryProvider: ITtsProvider;
  private fallbackProvider: ITtsProvider;

  constructor() {
    this.fallbackProvider = new MockTtsProvider();
    this.primaryProvider = this.resolveProvider(config.ttsProvider);
  }

  private resolveProvider(providerName: string): ITtsProvider {
    switch (providerName.toLowerCase()) {
      case 'edge-tts':
      case 'google':
      case 'webapi':
        return new EdgeTtsProvider();
      case 'mock':
      default:
        return this.fallbackProvider;
    }
  }

  public getActiveProviderName(): string {
    return this.primaryProvider.name;
  }

  async synthesize(request: TtsRequest): Promise<TtsResult> {
    try {
      if (this.primaryProvider.isAvailable()) {
        return await this.primaryProvider.synthesize(request);
      }
    } catch (err) {
      console.warn(`[TtsService] Primary provider failed:`, err);
    }

    return await this.fallbackProvider.synthesize(request);
  }
}

export const ttsService = new TtsService();
