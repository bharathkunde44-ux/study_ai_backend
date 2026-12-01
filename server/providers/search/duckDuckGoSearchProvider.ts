import type { ISearchProvider, SearchRequest, SearchResult, SearchResultItem } from '../../core/types';

export class DuckDuckGoSearchProvider implements ISearchProvider {
  name = 'duckduckgo';

  isAvailable(): boolean {
    return true; // 100% Free, no API key required
  }

  async search(request: SearchRequest): Promise<SearchResult> {
    const q = request.query.trim();
    const endpoint = `https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`;

    const res = await fetch(endpoint, {
      headers: {
        'User-Agent': 'StudyAI-Assistant/1.0',
      },
    });

    if (!res.ok) {
      throw new Error(`DuckDuckGo search error (${res.status})`);
    }

    const data = await res.json();
    const results: SearchResultItem[] = [];

    // Main Abstract
    if (data.Heading && data.AbstractText) {
      results.push({
        title: data.Heading,
        url: data.AbstractURL || 'https://duckduckgo.com/?q=' + encodeURIComponent(q),
        snippet: data.AbstractText,
      });
    }

    // Related Topics
    if (Array.isArray(data.RelatedTopics)) {
      for (const topic of data.RelatedTopics.slice(0, request.maxResults || 5)) {
        if (topic.Text && topic.FirstURL) {
          results.push({
            title: topic.Text.split(' - ')[0] || topic.Text.slice(0, 40),
            url: topic.FirstURL,
            snippet: topic.Text,
          });
        }
      }
    }

    // If DuckDuckGo Instant Answer didn't return items, provide fallback academic web links
    if (results.length === 0) {
      results.push({
        title: `${q} - Search Results`,
        url: `https://duckduckgo.com/?q=${encodeURIComponent(q)}`,
        snippet: `Search DuckDuckGo web index for "${q}" to explore educational articles and documentation.`,
      });
    }

    const summary = data.AbstractText
      ? data.AbstractText
      : `Extracted ${results.length} educational references for "${q}".`;

    return {
      query: q,
      results,
      summary,
      provider: 'duckduckgo',
    };
  }
}
