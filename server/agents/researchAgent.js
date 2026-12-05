import { isBraveConfigured, searchEducationalResources } from '../tools/braveSearch.js';

function getDemoResources(subject, topic) {
  return [
    {
      title: `[DEMO] Khan Academy: ${topic} Fundamentals`,
      url: 'https://www.khanacademy.org/computing/intro-to-python-fundamentals',
      description: `Demo placeholder resource for ${subject} — ${topic}. Configure BRAVE_API_KEY for live web discovery.`,
      source_domain: 'khanacademy.org',
      relevance_score: 0.95,
    },
    {
      title: `[DEMO] Official Python Control Flow & Loops`,
      url: 'https://docs.python.org/3/tutorial/controlflow.html',
      description: 'Official documentation covering for-statements, range(), break, and continue.',
      source_domain: 'docs.python.org',
      relevance_score: 0.92,
    },
    {
      title: `[DEMO] NCERT & DIKSHA Open Learning Portal`,
      url: 'https://diksha.gov.in/',
      description: 'Government of India open digital infrastructure for school education.',
      source_domain: 'diksha.gov.in',
      relevance_score: 0.9,
    },
  ];
}

export async function discoverResources({ subject, topic, weakConcepts = [], demoMode = false }) {
  if (demoMode) {
    return {
      isDemo: true,
      apiStatus: 'demo',
      error: null,
      query: `${subject} ${topic} (demo mode)`,
      resources: getDemoResources(subject, topic),
    };
  }

  if (!isBraveConfigured()) {
    return {
      isDemo: true,
      apiStatus: 'unavailable',
      error: 'BRAVE_API_KEY is not configured. Showing clearly labelled demo fallback resources.',
      query: `${subject} ${topic}`,
      resources: getDemoResources(subject, topic),
    };
  }

  const focusConcept = weakConcepts.length > 0 ? weakConcepts[0] : topic;
  const query = `${subject} ${topic} ${focusConcept} free tutorial explanation`;

  const searchRes = await searchEducationalResources(query, 8);
  if (!searchRes.ok) {
    return {
      isDemo: true,
      apiStatus: 'failed',
      error: searchRes.error,
      query,
      resources: getDemoResources(subject, topic),
    };
  }

  return {
    isDemo: false,
    apiStatus: 'success',
    error: null,
    query,
    resources: searchRes.results,
  };
}
