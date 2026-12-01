import type { ITextProvider, TextGenerationRequest, TextGenerationResult } from '../../core/types';

function combineSignalWithTimeout(callerSignal?: AbortSignal, timeoutMs: number = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new Error(`Gemini request timed out after ${timeoutMs}ms`));
  }, timeoutMs);

  const onCallerAbort = () => {
    controller.abort(callerSignal?.reason);
  };

  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort(callerSignal.reason);
    } else {
      callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    clearTimer: () => {
      clearTimeout(timer);
    },
    cleanup: () => {
      clearTimeout(timer);
      if (callerSignal) {
        callerSignal.removeEventListener('abort', onCallerAbort);
      }
    },
  };
}

export class GeminiTextProvider implements ITextProvider {
  name = 'gemini';
  private apiKey: string;
  private model: string;

  constructor(apiKey: string, model: string = 'gemini-3-flash-preview') {
    this.apiKey = apiKey;
    this.model = model;
  }

  isAvailable(): boolean {
    return Boolean(this.apiKey && this.apiKey.trim().length > 0);
  }

  private buildSystemInstruction(persona?: string): string {
    if (persona === 'Academic') {
      return `You are StudyAI Academic Tutor, an elite university professor and scientific researcher. Provide rigorous, mathematically precise, formal, and deeply structured explanations with clear headings, bullet points, formal terminology, and LaTeX equations ($...$ or $$...$$).`;
    }
    return `You are StudyAI Friendly Tutor, an encouraging, warm, creative study companion. Explain concepts using real-world analogies, concise points, engaging examples, and clear formatted markdown.`;
  }

  private buildContents(request: TextGenerationRequest): any[] {
    const rawHistory = (request.history || [])
      .filter((h) => h && h.content && h.content.trim().length > 0)
      .slice(-16); // Bounded history window

    const contents: any[] = [];

    // Ensure contents starts with 'user' and roles strictly alternate ('user' -> 'model' -> 'user'...)
    for (const item of rawHistory) {
      const role = item.role === 'user' ? 'user' : 'model';

      // Gemini requires first content in multiturn to have role 'user'
      if (contents.length === 0 && role === 'model') {
        continue;
      }

      if (contents.length > 0 && contents[contents.length - 1].role === role) {
        // Consecutive turns of same role: merge text parts
        contents[contents.length - 1].parts.push({ text: item.content.trim() });
      } else {
        contents.push({
          role,
          parts: [{ text: item.content.trim() }],
        });
      }
    }

    // Current user message parts
    const currentParts: any[] = [];

    // Attachment
    if (request.attachment) {
      if (request.attachment.imageData) {
        const cleanBase64 = request.attachment.imageData.replace(/^data:[^;]+;base64,/, '');
        currentParts.push({
          inlineData: {
            mimeType: request.attachment.mimeType || 'image/jpeg',
            data: cleanBase64,
          },
        });
      }
      if (request.attachment.content) {
        currentParts.push({
          text: `[Attached Document Content: "${request.attachment.name}"]\n${request.attachment.content.slice(0, 30000)}`,
        });
      }
    }

    currentParts.push({ text: request.question.trim() });

    // Append current user message ensuring alternating turns
    if (contents.length > 0 && contents[contents.length - 1].role === 'user') {
      contents[contents.length - 1].parts.push(...currentParts);
    } else {
      contents.push({
        role: 'user',
        parts: currentParts,
      });
    }

    return contents;
  }

  async generateAnswer(request: TextGenerationRequest, signal?: AbortSignal): Promise<TextGenerationResult> {
    if (!this.isAvailable()) {
      throw new Error('GEMINI_API_KEY is missing or unconfigured.');
    }

    const modelsToTry = [this.model];
    let lastError: Error | null = null;

    for (const currentModel of modelsToTry) {
      const timeoutHelper = combineSignalWithTimeout(signal, 6000);
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${currentModel}:generateContent?key=${this.apiKey}`;
        const payload = {
          systemInstruction: {
            parts: [{ text: this.buildSystemInstruction(request.persona) }],
          },
          contents: this.buildContents(request),
          generationConfig: {
            temperature: request.persona === 'Academic' ? 0.3 : 0.7,
            maxOutputTokens: 4096,
            thinkingConfig: { thinkingBudget: 0 },
          },
        };

        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: timeoutHelper.signal,
        });

        if (res.status === 401 || res.status === 403) {
          const errorText = await res.text().catch(() => '');
          throw new Error(`Gemini authentication error (${res.status}): ${errorText}`);
        }

        if (!res.ok) {
          const errorText = await res.text().catch(() => '');
          throw new Error(`Gemini API error (${res.status}): ${errorText}`);
        }

        const data = await res.json();
        const candidate = data.candidates?.[0];
        const parts = candidate?.content?.parts;
        const text = Array.isArray(parts)
          ? parts.filter((p: any) => !p.thought && p.text).map((p: any) => p.text).join('')
          : candidate?.content?.parts?.[0]?.text || '';

        if (!text || !text.trim()) {
          throw new Error(`Gemini model ${currentModel} returned an empty or missing response.`);
        }

        return {
          text,
          provider: 'gemini',
          model: currentModel,
          usage: data.usageMetadata
            ? {
                promptTokens: data.usageMetadata.promptTokenCount,
                completionTokens: data.usageMetadata.candidatesTokenCount,
                totalTokens: data.usageMetadata.totalTokenCount,
              }
            : undefined,
        };
      } catch (err: any) {
        lastError = err;
        // If authentication failed, fail fast without iterating more models
        if (err.message?.includes('authentication error')) {
          throw err;
        }
        console.warn(`[GeminiTextProvider] generateContent failed with model ${currentModel}: ${err.message}. Trying next candidate...`);
      } finally {
        timeoutHelper.cleanup();
      }
    }

    throw lastError || new Error('All Gemini models failed to generate a response.');
  }

  async streamAnswer(
    request: TextGenerationRequest,
    onChunk: (chunk: string) => void,
    signal?: AbortSignal
  ): Promise<TextGenerationResult> {
    if (!this.isAvailable()) {
      throw new Error('GEMINI_API_KEY is missing or unconfigured.');
    }

    let chunksEmitted = 0;
    const safeOnChunk = (chunk: string) => {
      if (chunksEmitted === 0) {
        timeoutHelper.clearTimer();
      }
      chunksEmitted++;
      onChunk(chunk);
    };

    const timeoutHelper = combineSignalWithTimeout(signal, 6000);

    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:streamGenerateContent?alt=sse&key=${this.apiKey}`;
      const payload = {
        systemInstruction: {
          parts: [{ text: this.buildSystemInstruction(request.persona) }],
        },
        contents: this.buildContents(request),
        generationConfig: {
          temperature: request.persona === 'Academic' ? 0.3 : 0.7,
          maxOutputTokens: 4096,
          thinkingConfig: { thinkingBudget: 0 },
        },
      };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: timeoutHelper.signal,
      });

      if (!res.ok) {
        const errorText = await res.text().catch(() => '');
        throw new Error(`Gemini streaming API error (${res.status}): ${errorText}`);
      }

      if (!res.body) {
        throw new Error('Gemini streaming response body is missing.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let accumulatedText = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith(':')) continue;

          if (trimmed.startsWith('data:')) {
            const jsonStr = trimmed.slice(5).trim();
            if (jsonStr === '[DONE]') continue;

            try {
              const parsed = JSON.parse(jsonStr);
              const parts = parsed.candidates?.[0]?.content?.parts;
              if (Array.isArray(parts)) {
                for (const part of parts) {
                  if (part.text && !part.thought) {
                    accumulatedText += part.text;
                    safeOnChunk(part.text);
                  }
                }
              } else {
                const chunk = parsed.candidates?.[0]?.content?.parts?.[0]?.text;
                if (chunk) {
                  accumulatedText += chunk;
                  safeOnChunk(chunk);
                }
              }
            } catch {
              // non-json chunks or partial
            }
          }
        }
      }

      if (accumulatedText.trim().length > 0) {
        return {
          text: accumulatedText,
          provider: 'gemini',
          model: this.model,
        };
      }

      throw new Error('Gemini native stream completed with empty content.');
    } catch (streamErr: any) {
      // Re-throw immediately:
      // If chunksEmitted > 0: rethrow terminates SSE cleanly without appending secondary output
      // If chunksEmitted === 0: rethrow allows AnswerService to cascade immediately to Groq (no redundant retry)
      throw streamErr;
    } finally {
      timeoutHelper.cleanup();
    }
  }
}
