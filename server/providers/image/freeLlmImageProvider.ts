import type { IImageProvider, ImageGenerationRequest, ImageGenerationResult } from '../../core/types';

export class FreeLlmImageProvider implements IImageProvider {
  name = 'freellmapi';
  private apiKey: string;
  private baseUrl: string;

  constructor(apiKey: string, baseUrl: string = 'http://localhost:3001/v1') {
    this.apiKey = (apiKey || '').trim();
    this.baseUrl = (baseUrl || 'http://localhost:3001/v1').replace(/\/+$/, '');
  }

  isAvailable(): boolean {
    return Boolean(this.apiKey && this.apiKey.length > 0);
  }

  async generateImage(request: ImageGenerationRequest): Promise<ImageGenerationResult> {
    if (!this.isAvailable()) {
      throw new Error('FREELLMAPI_API_KEY is missing or unconfigured.');
    }

    let enhancedPrompt = request.prompt.trim();
    if (request.style === 'diagram' || (!request.style && !enhancedPrompt.toLowerCase().includes('diagram'))) {
      enhancedPrompt = `Clean educational scientific diagram, clear labels, high resolution, textbook illustration, dark background aesthetic: ${enhancedPrompt}`;
    }

    const endpoint = `${this.baseUrl}/images/generations`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000); // 25s timeout

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          prompt: enhancedPrompt,
          n: 1,
          size: `${request.width || 1024}x${request.height || 1024}`,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        throw new Error(`FreeLLMAPI Image error (${response.status}): ${errorText.slice(0, 200)}`);
      }

      const json = await response.json().catch(() => null);
      if (!json || !Array.isArray(json.data) || json.data.length === 0) {
        throw new Error('FreeLLMAPI Image returned empty or invalid response format.');
      }

      const firstItem = json.data[0];
      let imageUrl = '';
      let mimeType = 'image/png';

      if (firstItem.url) {
        imageUrl = firstItem.url;
      } else if (firstItem.b64_json) {
        imageUrl = `data:image/png;base64,${firstItem.b64_json}`;
      } else {
        throw new Error('FreeLLMAPI Image returned item without url or b64_json.');
      }

      return {
        imageUrl,
        mimeType,
        provider: 'freellmapi',
        prompt: request.prompt,
        revisedPrompt: enhancedPrompt,
      };
    } catch (err: any) {
      if (err.name === 'AbortError' || controller.signal.aborted) {
        throw new Error('FreeLLMAPI Image generation timed out after 25 seconds.');
      }
      throw err;
    } finally {
      clearTimeout(timeout);
    }
  }
}
