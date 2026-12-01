import type { IImageProvider, ImageGenerationRequest, ImageGenerationResult } from '../../core/types';

export class PollinationsImageProvider implements IImageProvider {
  name = 'pollinations';
  private cooldownUntil: number | null = null;

  isAvailable(): boolean {
    if (this.cooldownUntil !== null) {
      if (Date.now() < this.cooldownUntil) {
        return false;
      }
      // Cooldown window has elapsed
      console.info(`[Pollinations] Cooldown expired`);
      this.cooldownUntil = null;
    }
    return true;
  }

  private parseRetryAfter(header: string | null): number | null {
    if (!header) return null;
    const seconds = parseInt(header, 10);
    if (!isNaN(seconds) && seconds > 0) {
      return seconds;
    }
    const dateMs = Date.parse(header);
    if (!isNaN(dateMs)) {
      const diffSec = Math.ceil((dateMs - Date.now()) / 1000);
      return diffSec > 0 ? diffSec : null;
    }
    return null;
  }

  private setCooldown(statusOrReason: string, retryAfterHeader?: string | null, defaultSeconds: number = 30): void {
    let seconds = defaultSeconds;
    const parsed = this.parseRetryAfter(retryAfterHeader || null);
    if (parsed !== null) {
      // Respect Retry-After header, capped to safe maximum of 60 seconds
      seconds = Math.min(Math.max(parsed, 1), 60);
    }
    this.cooldownUntil = Date.now() + seconds * 1000;
    console.warn(`[Pollinations] ${statusOrReason} — cooldown ${seconds}s`);
  }

  async generateImage(request: ImageGenerationRequest): Promise<ImageGenerationResult> {
    const width = request.width || 1024;
    const height = request.height || 1024;
    const seed = request.seed || Math.floor(Math.random() * 1000000);

    // Optimize educational diagram prompt for high clarity
    let enhancedPrompt = request.prompt.trim();
    if (request.style === 'diagram' || (!request.style && !enhancedPrompt.toLowerCase().includes('diagram'))) {
      enhancedPrompt = `Clean educational scientific diagram, clear labels, high resolution, textbook illustration, dark background aesthetic: ${enhancedPrompt}`;
    }

    const encoded = encodeURIComponent(enhancedPrompt);
    // model=flux is REQUIRED — omitting it causes Pollinations to return HTTP 500
    // nologo=true suppresses the Pollinations watermark
    const imageUrl = `https://image.pollinations.ai/prompt/${encoded}?width=${width}&height=${height}&model=flux&seed=${seed}&nologo=true`;

    // Pollinations image generation can take 20–60 seconds on the free tier
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000); // 60s timeout

    try {
      const response = await fetch(imageUrl, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          'User-Agent': 'StudyAI/2.0 (Educational Visual Generator)',
          'Accept': 'image/jpeg,image/png,image/*;q=0.8',
        },
      });

      if (!response.ok) {
        const retryAfter = response.headers.get('retry-after');
        if (response.status === 402) {
          this.setCooldown('HTTP 402', retryAfter, 30);
        } else if (response.status === 429) {
          this.setCooldown('HTTP 429', retryAfter, 30);
        } else if (response.status === 503) {
          this.setCooldown('HTTP 503', retryAfter, 30);
        } else {
          this.setCooldown(`HTTP ${response.status}`, retryAfter, 30);
        }
        throw new Error(`Pollinations HTTP ${response.status} (${response.statusText})`);
      }

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.toLowerCase().startsWith('image/')) {
        this.setCooldown('Invalid content-type', null, 30);
        throw new Error(`Pollinations returned invalid content-type: ${contentType}`);
      }

      // Verify payload is fully downloaded and not empty
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength < 500) {
        this.setCooldown('Corrupt payload', null, 30);
        throw new Error(`Pollinations returned empty or corrupted image data (${buffer.byteLength} bytes)`);
      }

      // Success: clear any active failure or cooldown state
      this.cooldownUntil = null;

      return {
        imageUrl,
        mimeType: contentType.split(';')[0].trim() || 'image/jpeg',
        provider: 'pollinations',
        prompt: request.prompt,
        revisedPrompt: enhancedPrompt,
      };
    } catch (err: any) {
      if (err.name === 'AbortError' || controller.signal.aborted) {
        this.setCooldown('Timeout (60s)', null, 30);
        throw new Error('Pollinations request timed out after 60 seconds.');
      }
      // If cooldown was not already registered (e.g. DNS or network drop)
      if (this.cooldownUntil === null || Date.now() >= this.cooldownUntil) {
        this.setCooldown('Network failure', null, 30);
      }
      throw err;
    } finally {
      clearTimeout(timeout);
    }
  }
}
