// SPDX-FileCopyrightText: 2025 Contributors to the CitrineOS Project
//
// SPDX-License-Identifier: Apache-2.0

import type { Page, Route } from '@playwright/test';

const HASURA_GLOB = '**/v1/graphql';

async function fulfillJson(
  route: Route,
  status: number,
  body: Record<string, unknown>,
): Promise<void> {
  await route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

export async function forceHasura401(page: Page): Promise<void> {
  await page.route(HASURA_GLOB, (route) =>
    fulfillJson(route, 401, {
      errors: [{ message: 'Unauthorized', extensions: { code: 'unauthorized' } }],
    }),
  );
}

export async function forceHasura500(page: Page): Promise<void> {
  await page.route(HASURA_GLOB, (route) =>
    fulfillJson(route, 500, {
      errors: [{ message: 'Internal server error' }],
    }),
  );
}

export async function restoreAllRoutes(page: Page): Promise<void> {
  await page.unrouteAll({ behavior: 'wait' });
}

// Block Amazon Location map requests (style descriptor, tiles, sprites,
// glyphs) so specs don't depend on a real API key or the network. MapLibre
// reports the failed style load on its error event and the form keeps working.
// Used by location/map specs which exercise the form without needing real maps.
export async function blockMapRequests(page: Page): Promise<void> {
  await page.route('**/maps.geo.*.amazonaws.com/**', (route) => route.abort());
}
