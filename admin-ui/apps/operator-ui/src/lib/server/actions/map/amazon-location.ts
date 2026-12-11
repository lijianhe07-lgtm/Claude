// SPDX-FileCopyrightText: 2026 Contributors to the CitrineOS Project
//
// SPDX-License-Identifier: Apache-2.0
import 'server-only';

import config from '@lib/utils/config';

/**
 * Calls the Amazon Location Places v2 API with the configured API key.
 * The key may be referer-restricted, so server-side calls present the
 * deployment's own URL as the Referer.
 */
export async function amazonPlacesFetch(path: string, init?: RequestInit): Promise<Response> {
  if (!config.amazonLocationApiKey) {
    throw new Error('Amazon Location API key is not configured');
  }

  const url = new URL(`https://places.geo.${config.amazonLocationRegion}.amazonaws.com/v2/${path}`);
  url.searchParams.set('key', config.amazonLocationApiKey);

  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');
  const referer = normalizeReferer(config.amazonLocationReferer);
  if (referer) headers.set('Referer', referer);

  return fetch(url, { ...init, headers, cache: 'no-store' });
}

function normalizeReferer(value?: string): string | undefined {
  if (!value) return undefined;
  try {
    // "https://host" -> "https://host/" so it matches a "https://host/*" restriction.
    return new URL(value).toString();
  } catch {
    return undefined;
  }
}
