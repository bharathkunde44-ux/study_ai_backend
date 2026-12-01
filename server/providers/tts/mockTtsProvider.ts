import type { ITtsProvider, TtsRequest, TtsResult } from '../../core/types';

export class MockTtsProvider implements ITtsProvider {
  name = 'mock';

  isAvailable(): boolean {
    return true;
  }

  async synthesize(request: TtsRequest): Promise<TtsResult> {
    return {
      mimeType: 'audio/mp3',
      provider: 'mock',
    };
  }
}
