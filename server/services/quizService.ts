import type { IQuizProvider, QuizGenerationRequest, QuizGenerationResult } from '../core/types';
import { config } from '../config/providers';
import { GeminiQuizProvider } from '../providers/quiz/geminiQuizProvider';
import { MockQuizProvider } from '../providers/quiz/mockQuizProvider';

export class QuizService {
  private primaryProvider: IQuizProvider;
  private fallbackProvider: IQuizProvider;

  constructor() {
    this.fallbackProvider = new MockQuizProvider();
    this.primaryProvider = this.resolveProvider(config.quizProvider);
  }

  private resolveProvider(providerName: string): IQuizProvider {
    switch (providerName.toLowerCase()) {
      case 'gemini':
        if (config.geminiApiKey) {
          return new GeminiQuizProvider(config.geminiApiKey, config.geminiModel);
        }
        console.warn('[QuizService] GEMINI_API_KEY missing, using mock fallback.');
        return this.fallbackProvider;
      case 'mock':
      default:
        return this.fallbackProvider;
    }
  }

  public getActiveProviderName(): string {
    return this.primaryProvider.name;
  }

  async generateQuiz(request: QuizGenerationRequest): Promise<QuizGenerationResult> {
    try {
      if (this.primaryProvider.isAvailable()) {
        return await this.primaryProvider.generateQuiz(request);
      }
    } catch (err) {
      console.warn(`[QuizService] Primary provider failed:`, err);
    }

    return await this.fallbackProvider.generateQuiz(request);
  }
}

export const quizService = new QuizService();
