import type { ISearchProvider, SearchRequest, SearchResult, SearchResultItem } from '../../core/types';

export class TavilySearchProvider implements ISearchProvider {
  name = 'tavily';
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  isAvailable(): boolean {
    return Boolean(this.apiKey && this.apiKey.trim().length > 0);
  }

  async search(request: SearchRequest): Promise<SearchResult> {
    if (!this.isAvailable()) {
      throw new Error('TAVILY_API_KEY is missing or unconfigured.');
    }

    const res = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        api_key: this.apiKey,
        query: request.query,
        search_depth: 'basic',
        include_answer: true,
        max_results: request.maxResults || 5,
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Tavily search error (${res.status}): ${err}`);
    }

    const data = await res.json();
    const results: SearchResultItem[] = (data.results || []).map((r: any) => ({
      title: r.title || 'Source',
      url: r.url,
      snippet: r.content || '',
      publishedDate: r.published_date,
    }));

    return {
      query: request.query,
      results,
      summary: data.answer || undefined,
      provider: 'tavily',
    };
  }
}
