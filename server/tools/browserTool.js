import dns from 'node:dns/promises';
import net from 'node:net';
import { chromium } from 'playwright';
import { logger } from '../utils/logger.js';

export const ALLOWED_EDU_DOMAINS = [
  'ncert.nic.in',
  'epathshala.nic.in',
  'diksha.gov.in',
  'swayam.gov.in',
  'nptel.ac.in',
  'khanacademy.org',
  'docs.python.org',
  'developer.mozilla.org',
  'en.wikipedia.org',
  'ocw.mit.edu',
  'geeksforgeeks.org',
  'w3schools.com',
  'freecodecamp.org',
  'tutorialspoint.com',
  'openstax.org',
  'ck12.org',
  'brilliant.org',
  'mathisfun.com',
];

const NAVIGATION_TIMEOUT_MS = 10000;
const MAX_PAGES_PER_RUN = 4;

function isPrivateOrReservedIp(ip) {
  if (!ip) return true;
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
      return true;
    }
    return false;
  }
  return true;
}

export function isDomainAllowlisted(hostname) {
  const clean = hostname.replace(/^www\./, '').toLowerCase();
  return ALLOWED_EDU_DOMAINS.some((allowed) => clean === allowed || clean.endsWith(`.${allowed}`));
}

export async function validatePublicEducationalUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { valid: false, reason: 'Malformed URL' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, reason: `Blocked non-HTTPS protocol: ${parsed.protocol}` };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    net.isIP(hostname) !== 0
  ) {
    return { valid: false, reason: `Blocked local or IP hostname: ${hostname}` };
  }

  if (!isDomainAllowlisted(hostname)) {
    return { valid: false, reason: `Domain not in educational allowlist: ${hostname}` };
  }

  try {
    const records = await dns.lookup(hostname, { all: true });
    if (!records || records.length === 0) {
      return { valid: false, reason: 'DNS resolution returned no addresses' };
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        return { valid: false, reason: `Blocked private/reserved IP resolution (${rec.address})` };
      }
    }
  } catch (err) {
    return { valid: false, reason: `DNS lookup failed: ${err.message}` };
  }

  return { valid: true, parsed };
}

/**
 * Verifies candidate educational URLs using Playwright Chromium in headless mode.
 * Enforces allowlist, SSRF protection, redirect validation, no downloads, no form submission,
 * and strict page limits & timeouts.
 */
export async function verifyResourcesWithPlaywright(resources, { signal } = {}) {
  const limited = resources.slice(0, MAX_PAGES_PER_RUN);
  const skippedRemainder = resources.slice(MAX_PAGES_PER_RUN).map((r) => ({
    ...r,
    verification_status: 'skipped',
    verification_note: `Skipped: exceeds max ${MAX_PAGES_PER_RUN} pages per run`,
  }));

  const results = [];
  let browser = null;

  try {
    browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
  } catch (err) {
    logger.error('Failed to launch Playwright Chromium', { error: err.message });
    // Honest reporting: do not fabricate verification if browser failed to launch
    const failedList = resources.map((r) => ({
      ...r,
      verification_status: 'verification_failed',
      verification_note: 'Verification failed: Playwright Chromium failed to launch',
    }));
    return {
      browserAvailable: false,
      error: `Playwright Chromium unavailable: ${err.message}`,
      verified: [],
      unavailable: failedList,
      all: failedList,
    };
  }

  try {
    const context = await browser.newContext({
      acceptDownloads: false,
      javaScriptEnabled: true,
      userAgent: 'ShikshaSetu-ResourceVerifier/1.0 (+educational-link-check)',
    });

    for (const resource of limited) {
      if (signal?.aborted) {
        results.push({
          ...resource,
          verification_status: 'skipped',
          verification_note: 'Cancelled by user',
        });
        continue;
      }

      const start = Date.now();
      const validation = await validatePublicEducationalUrl(resource.url);
      if (!validation.valid) {
        results.push({
          ...resource,
          verification_status: 'blocked',
          verification_note: validation.reason,
          durationMs: Date.now() - start,
        });
        continue;
      }

      const page = await context.newPage();
      try {
        // Block downloads and non-document heavy media to keep checks fast & safe
        await page.route('**/*', (route) => {
          const type = route.request().resourceType();
          if (type === 'media' || type === 'font') {
            return route.abort();
          }
          return route.continue();
        });

        const response = await page.goto(resource.url, {
          waitUntil: 'domcontentloaded',
          timeout: NAVIGATION_TIMEOUT_MS,
        });

        const finalUrl = page.url();
        const finalValidation = await validatePublicEducationalUrl(finalUrl);
        if (!finalValidation.valid) {
          results.push({
            ...resource,
            verification_status: 'blocked',
            verification_note: `Redirected to non-allowlisted or unsafe URL: ${finalValidation.reason}`,
            durationMs: Date.now() - start,
          });
          continue;
        }

        const statusCode = response ? response.status() : 0;
        const pageTitle = (await page.title().catch(() => '')) || resource.title;

        if (statusCode >= 200 && statusCode < 400) {
          results.push({
            ...resource,
            url: finalUrl,
            verification_status: 'verified',
            statusCode,
            pageTitle: pageTitle.slice(0, 180),
            verification_note: `HTTP ${statusCode} OK (${pageTitle.slice(0, 60)})`,
            durationMs: Date.now() - start,
          });
        } else {
          results.push({
            ...resource,
            verification_status: 'unavailable',
            statusCode,
            verification_note: `HTTP ${statusCode} response`,
            durationMs: Date.now() - start,
          });
        }
      } catch (err) {
        const isTimeout = err.name === 'TimeoutError' || (err.message || '').toLowerCase().includes('timeout');
        results.push({
          ...resource,
          verification_status: isTimeout ? 'timeout' : 'verification_failed',
          verification_note: `${isTimeout ? 'Navigation timeout' : 'Verification error'}: ${err.message.slice(0, 120)}`,
          durationMs: Date.now() - start,
        });
      } finally {
        await page.close().catch(() => {});
      }
    }

    await context.close().catch(() => {});
  } finally {
    await browser.close().catch(() => {});
  }

  const all = [...results, ...skippedRemainder];
  return {
    browserAvailable: true,
    verified: all.filter((r) => r.verification_status === 'verified'),
    unavailable: all.filter((r) => r.verification_status !== 'verified'),
    all,
  };
}
