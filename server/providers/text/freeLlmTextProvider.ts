import type { ITextProvider, TextGenerationRequest, TextGenerationResult } from '../../core/types';

function combineSignalWithTimeout(callerSignal?: AbortSignal, timeoutMs: number = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new Error(`FreeLLMAPI request timed out after ${timeoutMs}ms`));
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

export class FreeLlmTextProvider implements ITextProvider {
  name = 'freellmapi';
  private apiKey: string;
  private baseUrl: string;
  private model: string;

  constructor(apiKey: string, baseUrl: string = 'http://localhost:3001/v1', model: string = 'auto') {
    this.apiKey = (apiKey || '').trim();
    this.baseUrl = (baseUrl || 'http://localhost:3001/v1').replace(/\/+$/, '');
    this.model = model || 'auto';
  }

  isAvailable(): boolean {
    return Boolean(this.apiKey && this.apiKey.length > 0);
  }

  private buildSystemPrompt(persona?: string): string {
    if (persona === 'Academic') {
      return `You are StudyAI Academic Tutor, an expert professor and researcher. Provide formal, structured, deeply rigorous educational breakdowns with headings, clear steps, and LaTeX math.`;
    }
    return `You are StudyAI Friendly Tutor, an encouraging study assistant. Explain topics simply with real-world analogies, concise bullet points, and friendly emojis.`;
  }

  private buildMessages(request: TextGenerationRequest): any[] {
    const historyMessages = (request.history || [])
      .filter((h) => h && h.content && h.content.trim().length > 0)
      .slice(-16)
      .map((h) => ({
        role: h.role === 'user' ? ('user' as const) : ('assistant' as const),
        content: h.content.trim(),
      }));

    return [
      { role: 'system', content: this.buildSystemPrompt(request.persona) },
      ...historyMessages,
      {
        role: 'user',
        content: request.attachment?.content
          ? `[Document Context: ${request.attachment.name}]\n${request.attachment.content.slice(0, 15000)}\n\nUser Question: ${request.question.trim()}`
          : request.question.trim(),
      },
    ];
  }

  async generateAnswer(request: TextGenerationRequest, signal?: AbortSignal): Promise<TextGenerationResult> {
    if (!this.isAvailable()) {
      throw new Error('FREELLMAPI_API_KEY is missing or unconfigured.');
    }

    const messages = this.buildMessages(request);
    const timeoutHelper = combineSignalWithTimeout(signal, 10000);

    try {
      const endpoint = `${this.baseUrl}/chat/completions`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          messages,
          temperature: request.persona === 'Academic' ? 0.3 : 0.7,
          max_tokens: 2048,
        }),
        signal: timeoutHelper.signal,
      });

      if (!res.ok) {
        const err = await res.text().catch(() => '');
        throw new Error(`FreeLLMAPI error (${res.status}): ${err.slice(0, 200)}`);
      }

      const data = await res.json();
      const text = data.choices?.[0]?.message?.content || '';

      if (!text || !text.trim()) {
        throw new Error(`FreeLLMAPI model ${this.model} returned an empty response.`);
      }

      return {
        text,
        provider: 'freellmapi',
        model: this.model,
        usage: data.usage
          ? {
              promptTokens: data.usage.prompt_tokens,
              completionTokens: data.usage.completion_tokens,
              totalTokens: data.usage.total_tokens,
            }
          : undefined,
      };
    } finally {
      timeoutHelper.cleanup();
    }
  }

  async streamAnswer(
    request: TextGenerationRequest,
    onChunk: (chunk: string) => void,
    signal?: AbortSignal
  ): Promise<TextGenerationResult> {
    if (!this.isAvailable()) {
      throw new Error('FREELLMAPI_API_KEY is missing or unconfigured.');
    }

    const messages = this.buildMessages(request);
    const timeoutHelper = combineSignalWithTimeout(signal, 10000);

    try {
      const endpoint = `${this.baseUrl}/chat/completions`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          messages,
          temperature: request.persona === 'Academic' ? 0.3 : 0.7,
          max_tokens: 2048,
          stream: true,
        }),
        signal: timeoutHelper.signal,
      });

      if (!res.ok || !res.body) {
        const err = await res.text().catch(() => '');
        throw new Error(`FreeLLMAPI streaming error (${res.status}): ${err.slice(0, 200)}`);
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
              const chunk = parsed.choices?.[0]?.delta?.content;
              if (chunk) {
                timeoutHelper.clearTimer();
                accumulatedText += chunk;
                onChunk(chunk);
              }
            } catch {
              // ignore parse errors on partial frames
            }
          }
        }
      }

      if (!accumulatedText || !accumulatedText.trim()) {
        throw new Error(`FreeLLMAPI stream produced an empty response.`);
      }

      return {
        text: accumulatedText,
        provider: 'freellmapi',
        model: this.model,
      };
    } finally {
      timeoutHelper.cleanup();
    }
  }
}
