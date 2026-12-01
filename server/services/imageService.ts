import type { IImageProvider, ImageGenerationRequest, ImageGenerationResult } from '../core/types';
import { config } from '../config/providers';
import { PollinationsImageProvider } from '../providers/image/pollinationsImageProvider';
import { CloudflareImageProvider } from '../providers/image/cloudflareImageProvider';
import { FreeLlmImageProvider } from '../providers/image/freeLlmImageProvider';
import { MockImageProvider } from '../providers/image/mockImageProvider';

export class ImageService {
  private pollinationsProvider: PollinationsImageProvider;
  private cloudflareProvider: CloudflareImageProvider;
  private freeLlmProvider: FreeLlmImageProvider;
  private mockProvider: MockImageProvider;
  private pollinationsQueue: Promise<void> = Promise.resolve();

  constructor() {
    this.pollinationsProvider = new PollinationsImageProvider();
    this.cloudflareProvider = new CloudflareImageProvider();
    this.freeLlmProvider = new FreeLlmImageProvider(config.freeLlmApiKey, config.freeLlmBaseUrl);
    this.mockProvider = new MockImageProvider();
  }

  public getActiveProviderName(): string {
    if (config.imageProvider === 'mock') return 'mock';
    if (this.pollinationsProvider.isAvailable()) return 'pollinations';
    if (this.cloudflareProvider.isAvailable()) return 'cloudflare';
    if (this.freeLlmProvider.isAvailable()) return 'freellmapi';
    return 'mock';
  }

  /**
   * Serializes access to Pollinations so that at most 1 generation runs at a time.
   */
  private async runWithPollinationsLock<T>(task: () => Promise<T>): Promise<T> {
    const previousLock = this.pollinationsQueue;
    let releaseLock: () => void;
    this.pollinationsQueue = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });

    try {
      await previousLock;
      return await task();
    } finally {
      releaseLock!();
    }
  }

  private async tryCloudflare(request: ImageGenerationRequest): Promise<ImageGenerationResult | null> {
    if (!this.cloudflareProvider.isAvailable()) {
      return null;
    }

    console.info('[ImageService] Trying Cloudflare');
    try {
      const cfResult = await this.cloudflareProvider.generateImage(request);
      if (cfResult && cfResult.imageUrl) {
        console.info('[ImageService] Cloudflare generation completed');
        return {
          ...cfResult,
          provider: 'cloudflare',
        };
      }
      console.warn('[ImageService] Cloudflare failed');
      return null;
    } catch (err: any) {
      console.warn('[ImageService] Cloudflare failed:', err?.message || err);
      return null;
    }
  }

  private async tryFreeLlm(request: ImageGenerationRequest): Promise<ImageGenerationResult | null> {
    if (!this.freeLlmProvider.isAvailable()) {
      return null;
    }

    console.info('[ImageService] Trying FreeLLMAPI Image backup');
    try {
      const freeLlmResult = await this.freeLlmProvider.generateImage(request);
      if (freeLlmResult && freeLlmResult.imageUrl) {
        console.info('[ImageService] FreeLLMAPI image generation completed');
        return {
          ...freeLlmResult,
          provider: 'freellmapi',
        };
      }
      console.warn('[ImageService] FreeLLMAPI image failed');
      return null;
    } catch (err: any) {
      console.warn('[ImageService] FreeLLMAPI image failed:', err?.message || err);
      return null;
    }
  }

  async generateImage(request: ImageGenerationRequest): Promise<ImageGenerationResult> {
    if (!request.prompt || request.prompt.trim().length === 0) {
      throw new Error('Image prompt cannot be empty.');
    }

    // Direct mock override if explicitly specified in config
    if (config.imageProvider === 'mock') {
      return this.executeMockFallback(request);
    }

    // ==========================================
    // 1. Try Pollinations (Primary)
    // ==========================================
    if (this.pollinationsProvider.name === 'pollinations') {
      // Fast path: if Pollinations is in cooldown, skip immediately without waiting
      if (!this.pollinationsProvider.isAvailable()) {
        console.info('[ImageService] Pollinations cooldown active');
        console.info('[ImageService] Pollinations unavailable/failed');
      } else {
        console.info('[ImageService] Trying Pollinations');
        try {
          const polResult = await this.runWithPollinationsLock(async () => {
            // Double-check availability after acquiring the lock
            if (!this.pollinationsProvider.isAvailable()) {
              console.info('[ImageService] Pollinations cooldown active');
              console.info('[ImageService] Pollinations unavailable/failed');
              return null;
            }

            console.info('[ImageService] Pollinations request started');
            try {
              const res = await this.pollinationsProvider.generateImage(request);
              console.info('[ImageService] Pollinations request completed');
              return res;
            } catch (err: any) {
              console.warn(`[ImageService] Primary provider (${this.pollinationsProvider.name}) failed:`, err?.message || err);
              console.info('[ImageService] Pollinations unavailable/failed');
              return null;
            }
          });

          if (polResult && polResult.imageUrl) {
            return {
              ...polResult,
              provider: 'pollinations',
            };
          }
        } catch (err: any) {
          console.warn(`[ImageService] Primary provider (${this.pollinationsProvider.name}) lock error:`, err?.message || err);
          console.info('[ImageService] Pollinations unavailable/failed');
        }
      }
    }

    // ==========================================
    // 2. Try Cloudflare (Secondary)
    // ==========================================
    const cloudflareResult = await this.tryCloudflare(request);
    if (cloudflareResult && cloudflareResult.imageUrl) {
      return cloudflareResult;
    }

    // ==========================================
    // 3. Try FreeLLMAPI (Tertiary / Backup)
    // ==========================================
    const freeLlmResult = await this.tryFreeLlm(request);
    if (freeLlmResult && freeLlmResult.imageUrl) {
      return freeLlmResult;
    }

    // ==========================================
    // 4. Guaranteed Mock Fallback
    // ==========================================
    return this.executeMockFallback(request);
  }

  private async executeMockFallback(request: ImageGenerationRequest): Promise<ImageGenerationResult> {
    console.info('[ImageService] Using MockImageProvider fallback');
    console.info(`[ImageService] Using MockImageProvider fallback for: "${request.prompt.slice(0, 40)}"`);
    const mockResult = await this.mockProvider.generateImage(request);
    return {
      ...mockResult,
      provider: 'mock',
    };
  }
}

export const imageService = new ImageService();
