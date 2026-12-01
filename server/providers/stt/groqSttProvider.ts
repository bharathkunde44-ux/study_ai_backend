import type { ISttProvider, SttRequest, SttResult } from '../../core/types';

export class GroqSttProvider implements ISttProvider {
  name = 'groq';
  private apiKey: string;
  private model: string;

  constructor(apiKey: string, model: string = 'whisper-large-v3-turbo') {
    this.apiKey = apiKey;
    this.model = model;
  }

  isAvailable(): boolean {
    return Boolean(this.apiKey && this.apiKey.trim().length > 0);
  }

  async transcribe(request: SttRequest): Promise<SttResult> {
    if (!this.isAvailable()) {
      throw new Error('GROQ_API_KEY is missing or unconfigured for STT.');
    }

    if (!request.audioBase64) {
      throw new Error('audioBase64 payload is required for transcription.');
    }

    // Convert Base64 audio to Buffer / Blob
    const cleanBase64 = request.audioBase64.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(cleanBase64, 'base64');
    const mimeType = request.mimeType || 'audio/webm';
    const extension = mimeType.includes('mp4') ? 'mp4' : mimeType.includes('wav') ? 'wav' : 'webm';

    const formData = new FormData();
    const blob = new Blob([buffer], { type: mimeType });
    formData.append('file', blob, `audio.${extension}`);
    formData.append('model', this.model);
    if (request.language) {
      formData.append('language', request.language);
    }

    const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: formData,
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Groq Whisper STT error (${res.status}): ${err}`);
    }

    const data = await res.json();
    return {
      text: data.text || '',
      provider: 'groq',
    };
  }
}
