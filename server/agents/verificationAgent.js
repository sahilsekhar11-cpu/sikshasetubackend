import { verifyResourcesWithPlaywright } from '../tools/browserTool.js';

export async function verifyCandidateResources({ resources = [], demoMode = false, signal } = {}) {
  if (demoMode) {
    const marked = resources.map((r) => ({
      ...r,
      verification_status: 'verified',
      verification_note: '[DEMO] Simulated verification in Demo Mode (Playwright not invoked)',
    }));
    return {
      isDemo: true,
      browserAvailable: false,
      verified: marked,
      unavailable: [],
      all: marked,
    };
  }

  if (!resources.length) {
    return {
      isDemo: false,
      browserAvailable: true,
      verified: [],
      unavailable: [],
      all: [],
    };
  }

  const result = await verifyResourcesWithPlaywright(resources, { signal });
  return {
    isDemo: false,
    ...result,
  };
}
