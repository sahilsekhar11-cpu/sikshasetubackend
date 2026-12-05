import { logger } from '../utils/logger.js';

const TRUSTED_EDU_DOMAINS = new Map([
  ['ncert.nic.in', 1.0],
  ['epathshala.nic.in', 0.98],
  ['diksha.gov.in', 0.98],
  ['swayam.gov.in', 0.96],
  ['nptel.ac.in', 0.95],
  ['khanacademy.org', 0.95],
  ['docs.python.org', 0.93],
  ['developer.mozilla.org', 0.92],
  ['openstax.org', 0.91],
  ['ck12.org', 0.9],
  ['ocw.mit.edu', 0.9],
  ['en.wikipedia.org', 0.85],
  ['freecodecamp.org', 0.85],
  ['geeksforgeeks.org', 0.82],
  ['w3schools.com', 0.8],
]);

export function isBraveConfigured() {
  return Boolean(process.env.BRAVE_API_KEY && process.env.BRAVE_API_KEY.trim().length > 0);
}

function extractDomain(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

function computeRelevanceScore(domain, rankIndex) {
  const base = Math.max(0.4, 0.85 - rankIndex * 0.05);
  for (const [trusted, boost] of TRUSTED_EDU_DOMAINS.entries()) {
    if (domain === trusted || domain.endsWith(`.${trusted}`)) {
      return Number(Math.min(1.0, (base + boost) / 2 + 0.1).toFixed(2));
    }
  }
  return Number(base.toFixed(2));
}

/**
 * Queries the real Brave Web Search API for free educational resources.
 * Retries once on transient errors. Never fabricates search results.
 */
export async function searchEducationalResources(query, count = 8) {
  if (!isBraveConfigured()) {
    return {
      ok: false,
      status: 'unavailable',
      error: 'BRAVE_API_KEY is not configured on the server.',
      results: [],
    };
  }

  const endpoint = new URL('https://api.search.brave.com/res/v1/web/search');
  endpoint.searchParams.set('q', query);
  endpoint.searchParams.set('count', String(Math.min(Math.max(count, 1), 15)));
  endpoint.searchParams.set('safesearch', 'strict');

  let lastError = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);

      const res = await fetch(endpoint.toString(), {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'Accept-Encoding': 'gzip',
          'X-Subscription-Token': process.env.BRAVE_API_KEY,
        },
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`Brave Search HTTP ${res.status}: ${text.slice(0, 120)}`);
      }

      const data = await res.json();
      const webResults = data?.web?.results || [];

      const seenUrls = new Set();
      const normalized = [];

      for (let i = 0; i < webResults.length; i++) {
        const item = webResults[i];
        if (!item?.url || !item?.title) continue;

        const cleanUrl = item.url.trim();
        if (seenUrls.has(cleanUrl)) continue;
        seenUrls.add(cleanUrl);

        const domain = extractDomain(cleanUrl);
        if (!domain) continue;

        normalized.push({
          title: item.title.trim(),
          url: cleanUrl,
          description: (item.description || '').trim(),
          source_domain: domain,
          relevance_score: computeRelevanceScore(domain, i),
        });
      }

      normalized.sort((a, b) => b.relevance_score - a.relevance_score);

      return {
        ok: true,
        status: 'success',
        results: normalized,
      };
    } catch (err) {
      lastError = err;
      logger.warn('Brave Search attempt failed', { attempt, error: err.message });
      if (attempt === 2) break;
    }
  }

  return {
    ok: false,
    status: 'failed',
    error: lastError?.message || 'Brave Search request failed',
    results: [],
  };
}
