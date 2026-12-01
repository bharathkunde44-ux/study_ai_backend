import type { ISearchProvider, SearchRequest, SearchResult } from '../../core/types';

export class MockSearchProvider implements ISearchProvider {
  name = 'mock';

  isAvailable(): boolean {
    return true;
  }

  async search(request: SearchRequest): Promise<SearchResult> {
    const q = request.query.trim();
    return {
      query: q,
      results: [
        {
          title: `${q} - Academic Overview & References`,
          url: 'https://en.wikipedia.org/wiki/Special:Search?search=' + encodeURIComponent(q),
          snippet: `Comprehensive academic and scholarly index covering fundamental principles, historical context, and current research frontiers on ${q}.`,
        },
        {
          title: `Scientific Documentation: ${q}`,
          url: 'https://scholar.google.com/scholar?q=' + encodeURIComponent(q),
          snippet: `Peer-reviewed studies, experimental methodologies, and analytical reviews centered around ${q}.`,
        },
      ],
      summary: `Found multiple academic sources regarding "${q}". The core consensus emphasizes reproducible results and structured framework implementations.`,
      provider: 'mock',
    };
  }
}
