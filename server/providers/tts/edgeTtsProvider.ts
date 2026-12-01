import type { ITtsProvider, TtsRequest, TtsResult } from '../../core/types';

export class EdgeTtsProvider implements ITtsProvider {
  name = 'edge-tts';

  isAvailable(): boolean {
    return true; // Free, keyless speech audio synthesis
  }

  async synthesize(request: TtsRequest): Promise<TtsResult> {
    const textSnippet = request.text.replace(/[*#`_~\[\]]/g, '').slice(0, 300).trim();
    const encoded = encodeURIComponent(textSnippet);

    // Free keyless TTS audio endpoint for high-clarity speech synthesis
    const audioUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=en&client=tw-ob&q=${encoded}`;

    return {
      audioUrl,
      mimeType: 'audio/mpeg',
      provider: 'edge-tts',
    };
  }
}
