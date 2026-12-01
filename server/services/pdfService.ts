import type { IPdfProvider, PdfSummaryRequest, PdfSummaryResult } from '../core/types';
import { config } from '../config/providers';
import { GeminiPdfProvider } from '../providers/pdf/geminiPdfProvider';
import { MockPdfProvider } from '../providers/pdf/mockPdfProvider';

export class PdfService {
  private primaryProvider: IPdfProvider;
  private fallbackProvider: IPdfProvider;

  constructor() {
    this.fallbackProvider = new MockPdfProvider();
    this.primaryProvider = this.resolveProvider(config.pdfProvider);
  }

  private resolveProvider(providerName: string): IPdfProvider {
    switch (providerName.toLowerCase()) {
      case 'gemini':
        if (config.geminiApiKey) {
          return new GeminiPdfProvider(config.geminiApiKey, config.geminiModel);
        }
        console.warn('[PdfService] GEMINI_API_KEY missing, using mock fallback.');
        return this.fallbackProvider;
      case 'mock':
      default:
        return this.fallbackProvider;
    }
  }

  public getActiveProviderName(): string {
    return this.primaryProvider.name;
  }

  async summarizePdf(request: PdfSummaryRequest): Promise<PdfSummaryResult> {
    if (!request.materialContent && !request.attachment?.content) {
      throw new Error('Document content is required for summarization.');
    }

    try {
      if (this.primaryProvider.isAvailable()) {
        return await this.primaryProvider.summarizePdf(request);
      }
    } catch (err) {
      console.warn(`[PdfService] Primary provider failed:`, err);
    }

    return await this.fallbackProvider.summarizePdf(request);
  }

  async askPdf(question: string, documentContent: string): Promise<string> {
    try {
      if (this.primaryProvider.isAvailable() && this.primaryProvider.askPdf) {
        return await this.primaryProvider.askPdf(question, documentContent);
      }
    } catch (err) {
      console.warn(`[PdfService] Primary askPdf failed:`, err);
    }

    return await this.fallbackProvider.askPdf!(question, documentContent);
  }
}

export const pdfService = new PdfService();
