import type { ISearchProvider, SearchRequest, SearchResult } from '../core/types';
import { config } from '../config/providers';
import { DuckDuckGoSearchProvider } from '../providers/search/duckDuckGoSearchProvider';
import { TavilySearchProvider } from '../providers/search/tavilySearchProvider';
import { MockSearchProvider } from '../providers/search/mockSearchProvider';

export class SearchService {
  private primaryProvider: ISearchProvider;
  private fallbackProvider: ISearchProvider;

  constructor() {
    this.fallbackProvider = new MockSearchProvider();
    this.primaryProvider = this.resolveProvider(config.searchProvider);
  }

  private resolveProvider(providerName: string): ISearchProvider {
    switch (providerName.toLowerCase()) {
      case 'tavily':
        if (config.tavilyApiKey) {
          return new TavilySearchProvider(config.tavilyApiKey);
        }
        console.warn('[SearchService] TAVILY_API_KEY missing, using duckduckgo.');
        return new DuckDuckGoSearchProvider();
      case 'duckduckgo':
        return new DuckDuckGoSearchProvider();
      case 'mock':
      default:
        return this.fallbackProvider;
    }
  }

  public getActiveProviderName(): string {
    return this.primaryProvider.name;
  }

  async search(request: SearchRequest): Promise<SearchResult> {
    if (!request.query || request.query.trim().length === 0) {
      throw new Error('Search query cannot be empty.');
    }

    try {
      if (this.primaryProvider.isAvailable()) {
        return await this.primaryProvider.search(request);
      }
    } catch (err) {
      console.warn(`[SearchService] Primary search provider failed:`, err);
    }

    return await this.fallbackProvider.search(request);
  }
}

export const searchService = new SearchService();
