import type { IImageProvider, ImageGenerationRequest, ImageGenerationResult } from '../../core/types';
import { config } from '../../config/providers';

export class CloudflareImageProvider implements IImageProvider {
  name = 'cloudflare';

  isAvailable(): boolean {
    const accountId = (config.cloudflareAccountId || process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
    const apiToken = (config.cloudflareApiToken || process.env.CLOUDFLARE_API_TOKEN || '').trim();
    return Boolean(accountId && apiToken);
  }

  async generateImage(request: ImageGenerationRequest): Promise<ImageGenerationResult> {
    const accountId = (config.cloudflareAccountId || process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
    const apiToken = (config.cloudflareApiToken || process.env.CLOUDFLARE_API_TOKEN || '').trim();

    if (!accountId || !apiToken) {
      throw new Error('Cloudflare credentials missing (CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_API_TOKEN).');
    }

    // Enhance prompt for educational visual clarity
    let enhancedPrompt = request.prompt.trim();
    if (request.style === 'diagram' || (!request.style && !enhancedPrompt.toLowerCase().includes('diagram'))) {
      enhancedPrompt = `Clean educational scientific diagram, clear labels, high resolution, textbook illustration, dark background aesthetic: ${enhancedPrompt}`;
    }

    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/black-forest-labs/flux-1-schnell`;

    const bodyPayload: Record<string, any> = {
      prompt: enhancedPrompt,
    };
    if (typeof request.seed === 'number') {
      bodyPayload.seed = request.seed;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45000); // 45s timeout

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Authorization': `Bearer ${apiToken}`,
          'Content-Type': 'application/json',
          'User-Agent': 'StudyAI/2.0 (Educational Visual Generator)',
        },
        body: JSON.stringify(bodyPayload),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        throw new Error(`Cloudflare HTTP ${response.status} (${response.statusText}): ${errorText.slice(0, 180)}`);
      }

      const json = await response.json().catch(() => null);
      if (!json) {
        throw new Error('Cloudflare returned malformed or non-JSON response.');
      }

      // Check success and result.image existence
      const rawImage = json?.result?.image;
      if (!rawImage || typeof rawImage !== 'string' || rawImage.trim().length === 0) {
        const errMsg = json?.errors?.length
          ? JSON.stringify(json.errors)
          : 'missing result.image property';
        throw new Error(`Cloudflare generation failed: ${errMsg}`);
      }

      // Convert result.image Base64 into data:image/jpeg;base64,{result.image}
      const cleanBase64 = rawImage.replace(/^data:image\/[a-zA-Z]+;base64,/, '').trim();
      const imageUrl = `data:image/jpeg;base64,${cleanBase64}`;

      return {
        imageUrl,
        mimeType: 'image/jpeg',
        provider: 'cloudflare',
        prompt: request.prompt,
        revisedPrompt: enhancedPrompt,
      };
    } catch (err: any) {
      if (err.name === 'AbortError' || controller.signal.aborted) {
        throw new Error('Cloudflare request timed out after 45 seconds.');
      }
      throw err;
    } finally {
      clearTimeout(timeout);
    }
  }
}
