import type { ITextProvider, TextGenerationRequest, TextGenerationResult } from '../core/types';
import { config } from '../config/providers';
import { GeminiTextProvider } from '../providers/text/geminiTextProvider';
import { GroqTextProvider } from '../providers/text/groqTextProvider';
import { FreeLlmTextProvider } from '../providers/text/freeLlmTextProvider';
import { MockTextProvider } from '../providers/text/mockTextProvider';

/**
 * Returns a sanitized error message suitable for server logs.
 * Strips any sensitive credentials, tokens, or authorization headers.
 */
function safeErr(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  return err.message
    .replace(/key=[A-Za-z0-9_\-]{10,}/gi, 'key=***')
    .replace(/Bearer\s+[A-Za-z0-9_\-\.]+/gi, 'Bearer ***')
    .replace(/Authorization:\s*\S+/gi, 'Authorization: ***')
    .replace(/AIza[0-9A-Za-z-_]{35}/g, 'AIza***')
    .replace(/gsk_[A-Za-z0-9]+/gi, 'gsk_***')
    .replace(/freellmapi-[A-Za-z0-9]+/gi, 'freellmapi-***');
}

export class AnswerService {
  /** Tier 1 – Gemini (Primary) */
  private primaryProvider: ITextProvider;
  /** Tier 2 – Groq (Secondary) */
  private secondaryProvider: ITextProvider;
  /** Tier 3 – FreeLLMAPI (Tertiary / Backup) */
  private backupProvider: ITextProvider;
  /** Tier 4 – Mock (Guaranteed Fallback) */
  private fallbackProvider: ITextProvider;

  constructor(
    primaryProvider?: ITextProvider,
    secondaryProvider?: ITextProvider,
    backupProvider?: ITextProvider,
    fallbackProvider?: ITextProvider
  ) {
    this.fallbackProvider = fallbackProvider || new MockTextProvider();
    this.primaryProvider = primaryProvider || new GeminiTextProvider(config.geminiApiKey, config.geminiModel);
    this.secondaryProvider = secondaryProvider || new GroqTextProvider(config.groqApiKey, config.groqModel);
    this.backupProvider = backupProvider || new FreeLlmTextProvider(config.freeLlmApiKey, config.freeLlmBaseUrl, config.freeLlmModel);
  }

  /**
   * Allows overriding providers (useful for integration tests)
   */
  public setProviders(
    primary?: ITextProvider,
    secondary?: ITextProvider,
    backup?: ITextProvider,
    fallback?: ITextProvider
  ): void {
    if (primary) this.primaryProvider = primary;
    if (secondary) this.secondaryProvider = secondary;
    if (backup) this.backupProvider = backup;
    if (fallback) this.fallbackProvider = fallback;
  }

  /**
   * Returns the name of the highest-priority currently available provider.
   */
  public getActiveProviderName(): string {
    if (this.primaryProvider.isAvailable()) return this.primaryProvider.name;
    if (this.secondaryProvider.isAvailable()) return this.secondaryProvider.name;
    if (this.backupProvider.isAvailable()) return this.backupProvider.name;
    return this.fallbackProvider.name;
  }

  // ─── Non-streaming ──────────────────────────────────────────────────────────

  async generateAnswer(request: TextGenerationRequest): Promise<TextGenerationResult> {
    // ── Tier 1: Gemini (Primary) ──────────────────────────────────────────────
    if (this.primaryProvider.isAvailable()) {
      const geminiStart = Date.now();
      try {
        console.log('[AnswerService] Gemini started');
        const result = await this.primaryProvider.generateAnswer(request);
        if (!result || !result.text || !result.text.trim()) {
          throw new Error('Gemini returned an empty response');
        }
        console.log(`[AnswerService] Gemini completed: ${Date.now() - geminiStart}ms`);
        return {
          ...result,
          provider: 'gemini',
        };
      } catch (err) {
        console.warn(`[AnswerService] Gemini failed: ${Date.now() - geminiStart}ms (${safeErr(err)})`);
      }
    } else {
      console.log('[AnswerService] Gemini unavailable (API key missing or empty)');
    }

    // ── Tier 2: Groq (Secondary) ──────────────────────────────────────────────
    if (this.secondaryProvider.isAvailable()) {
      const groqStart = Date.now();
      try {
        console.log('[AnswerService] Groq started');
        const result = await this.secondaryProvider.generateAnswer(request);
        if (!result || !result.text || !result.text.trim()) {
          throw new Error('Groq returned an empty response');
        }
        console.log(`[AnswerService] Groq completed: ${Date.now() - groqStart}ms`);
        return {
          ...result,
          provider: 'groq',
        };
      } catch (err) {
        console.warn(`[AnswerService] Groq failed: ${Date.now() - groqStart}ms (${safeErr(err)})`);
      }
    } else {
      console.log('[AnswerService] Groq unavailable (API key missing or empty)');
    }

    // ── Tier 3: FreeLLMAPI (Tertiary / Backup) ─────────────────────────────────
    if (this.backupProvider.isAvailable()) {
      const freeLlmStart = Date.now();
      try {
        console.log('[AnswerService] FreeLLMAPI started');
        const result = await this.backupProvider.generateAnswer(request);
        if (!result || !result.text || !result.text.trim()) {
          throw new Error('FreeLLMAPI returned an empty response');
        }
        console.log(`[AnswerService] FreeLLMAPI completed: ${Date.now() - freeLlmStart}ms`);
        return {
          ...result,
          provider: 'freellmapi',
        };
      } catch (err) {
        console.warn(`[AnswerService] FreeLLMAPI failed: ${Date.now() - freeLlmStart}ms (${safeErr(err)})`);
      }
    } else {
      console.log('[AnswerService] FreeLLMAPI unavailable');
    }

    // ── Tier 4: Mock (Guaranteed Fallback) ─────────────────────────────────────
    const mockStart = Date.now();
    const mockResult = await this.fallbackProvider.generateAnswer(request);
    console.log(`[AnswerService] Mock fallback: ${Date.now() - mockStart}ms`);
    return {
      ...mockResult,
      provider: 'mock',
    };
  }

  // ─── Streaming ──────────────────────────────────────────────────────────────

  async streamAnswer(
    request: TextGenerationRequest,
    onChunk: (chunk: string) => void,
    signal?: AbortSignal
  ): Promise<TextGenerationResult> {
    // ── Tier 1: Gemini stream (Primary) ───────────────────────────────────────
    if (this.primaryProvider.isAvailable() && this.primaryProvider.streamAnswer) {
      let chunksSent = 0;
      let ttftLogged = false;
      const geminiStart = Date.now();
      try {
        console.log('[AnswerService] Gemini started');
        const result = await this.primaryProvider.streamAnswer(
          request,
          (chunk) => {
            if (chunk) {
              if (!ttftLogged) {
                ttftLogged = true;
                console.log(`[AnswerService] Gemini TTFT: ${Date.now() - geminiStart}ms`);
              }
              chunksSent++;
              onChunk(chunk);
            }
          },
          signal
        );

        if (chunksSent === 0 || !result || !result.text || !result.text.trim()) {
          throw new Error('Gemini stream produced an empty response');
        }

        console.log(`[AnswerService] Gemini completed: ${Date.now() - geminiStart}ms`);
        return {
          ...result,
          provider: 'gemini',
        };
      } catch (err) {
        console.warn(`[AnswerService] Gemini failed: ${Date.now() - geminiStart}ms (${safeErr(err)})`);
        if (chunksSent > 0) {
          // Content already emitted to client.
          // Abort cascade to prevent corrupted or duplicated concatenated output.
          console.warn('[AnswerService] Gemini stream partially emitted; aborting cascade to prevent corruption.');
          throw err;
        }
        // Failure occurred before any content was sent; safe to proceed to Groq.
      }
    } else {
      console.log('[AnswerService] Gemini unavailable');
    }

    // ── Tier 2: Groq stream (Secondary) ───────────────────────────────────────
    if (this.secondaryProvider.isAvailable() && this.secondaryProvider.streamAnswer) {
      let chunksSent = 0;
      let ttftLogged = false;
      const groqStart = Date.now();
      try {
        console.log('[AnswerService] Groq started');
        const result = await this.secondaryProvider.streamAnswer(
          request,
          (chunk) => {
            if (chunk) {
              if (!ttftLogged) {
                ttftLogged = true;
                console.log(`[AnswerService] Groq TTFT: ${Date.now() - groqStart}ms`);
              }
              chunksSent++;
              onChunk(chunk);
            }
          },
          signal
        );

        if (chunksSent === 0 || !result || !result.text || !result.text.trim()) {
          throw new Error('Groq stream produced an empty response');
        }

        console.log(`[AnswerService] Groq completed: ${Date.now() - groqStart}ms`);
        return {
          ...result,
          provider: 'groq',
        };
      } catch (err) {
        console.warn(`[AnswerService] Groq failed: ${Date.now() - groqStart}ms (${safeErr(err)})`);
        if (chunksSent > 0) {
          // Content already emitted to client.
          console.warn('[AnswerService] Groq stream partially emitted; aborting cascade to prevent corruption.');
          throw err;
        }
        // Failure occurred before any content was sent; safe to proceed to FreeLLMAPI.
      }
    } else {
      console.log('[AnswerService] Groq unavailable');
    }

    // ── Tier 3: FreeLLMAPI stream (Tertiary / Backup) ──────────────────────────
    if (this.backupProvider.isAvailable() && this.backupProvider.streamAnswer) {
      let chunksSent = 0;
      let ttftLogged = false;
      const freeLlmStart = Date.now();
      try {
        console.log('[AnswerService] FreeLLMAPI started');
        const result = await this.backupProvider.streamAnswer(
          request,
          (chunk) => {
            if (chunk) {
              if (!ttftLogged) {
                ttftLogged = true;
                console.log(`[AnswerService] FreeLLMAPI TTFT: ${Date.now() - freeLlmStart}ms`);
              }
              chunksSent++;
              onChunk(chunk);
            }
          },
          signal
        );

        if (chunksSent === 0 || !result || !result.text || !result.text.trim()) {
          throw new Error('FreeLLMAPI stream produced an empty response');
        }

        console.log(`[AnswerService] FreeLLMAPI completed: ${Date.now() - freeLlmStart}ms`);
        return {
          ...result,
          provider: 'freellmapi',
        };
      } catch (err) {
        console.warn(`[AnswerService] FreeLLMAPI failed: ${Date.now() - freeLlmStart}ms (${safeErr(err)})`);
        if (chunksSent > 0) {
          // Content already emitted to client.
          console.warn('[AnswerService] FreeLLMAPI stream partially emitted; aborting cascade to prevent corruption.');
          throw err;
        }
        // Failure occurred before any content was sent; safe to proceed to Mock.
      }
    } else {
      console.log('[AnswerService] FreeLLMAPI unavailable');
    }

    // ── Tier 4: Mock stream (Guaranteed Fallback) ──────────────────────────────
    const mockStart = Date.now();
    const mockResult = await this.fallbackProvider.streamAnswer!(request, onChunk, signal);
    console.log(`[AnswerService] Mock fallback: ${Date.now() - mockStart}ms`);
    return {
      ...mockResult,
      provider: 'mock',
    };
  }
}

export const answerService = new AnswerService();
