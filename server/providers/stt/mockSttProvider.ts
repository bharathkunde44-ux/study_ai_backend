import type { ISttProvider, SttRequest, SttResult } from '../../core/types';

export class MockSttProvider implements ISttProvider {
  name = 'mock';

  isAvailable(): boolean {
    return true;
  }

  async transcribe(request: SttRequest): Promise<SttResult> {
    return {
      text: 'Explain the core concepts of object-oriented programming in Java.',
      language: request.language || 'en',
      durationSeconds: 3.5,
      provider: 'mock',
    };
  }
}
