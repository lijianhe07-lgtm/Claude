// SPDX-FileCopyrightText: 2025 Contributors to the CitrineOS Project
//
// SPDX-License-Identifier: Apache-2.0

import { test, expect } from '../../fixtures';
import { OverviewPage } from '../../pages/overview-page';
import { blockMapRequests, restoreAllRoutes } from '../../utils/route-overrides';

test.use({ storageState: 'playwright/.auth/admin.json' });

test.describe('overview › dashboard', () => {
  // CI has no Maps key, so /overview otherwise fires live requests at
  // Amazon Location (style, tiles) on every
  // test — external network has no business in these assertions. E2E-011
  // opts back out below because the live SDK is exactly what it tests.
  test.beforeEach(async ({ page }) => {
    await blockMapRequests(page);
  });
  test('E2E-010: KPI cards render their headings on /overview', async ({
    page,
    seededLocation,
    seededStation,
    seededTransaction,
  }) => {
    void seededLocation;
    void seededStation;
    void seededTransaction;

    const overview = new OverviewPage(page);
    await overview.goto();

    // The KPI headings sit inside query-bound skeletons; under CI load the
    // Hasura round trips can far outlive the default expect timeout.
    await expect(overview.kpiOnlineHeading).toBeVisible({ timeout: 60_000 });
    await expect(overview.kpiActiveTransactionsHeading).toBeVisible({ timeout: 60_000 });
    await expect(overview.kpiPluginSuccessHeading).toBeVisible({ timeout: 60_000 });
    await expect(overview.kpiChargerActivityHeading).toBeVisible({ timeout: 60_000 });
    await expect(overview.locationsCardHeading).toBeVisible({ timeout: 60_000 });
  });

  test('E2E-011: Locations card mounts the map surface when MAPS_E2E_KEY is provisioned', async ({
    page,
    seededLocation,
  }) => {
    // The Locations card renders LocationMapV2, which fetches the map settings
    // via a server action and then mounts a MapLibre map on Amazon Location
    // tiles. Without an API key a "not configured" placeholder is rendered and
    // the `.maplibregl-canvas` surface never appears, so the test is gated on
    // the key being present. Provision MAPS_E2E_KEY (and wire it through as
    // AMAZON_LOCATION_API_KEY for the UI under test) to exercise the live render.
    test.skip(
      !process.env.MAPS_E2E_KEY,
      'MAPS_E2E_KEY not provisioned; the map is not configured and the map surface never mounts.',
    );
    void seededLocation;

    // This test wants the real SDK — undo the suite-wide Maps block.
    await restoreAllRoutes(page);

    const overview = new OverviewPage(page);
    await overview.goto();

    await expect(overview.locationsMapSurface).toBeVisible({ timeout: 30_000 });
  });

  test('E2E-012: Active Transactions card surfaces an active session', async ({
    page,
    seededLocation,
    seededStation,
    seededTransaction,
  }) => {
    void seededLocation;
    void seededStation;

    const overview = new OverviewPage(page);
    await overview.goto();

    await expect(overview.kpiActiveTransactionsHeading).toBeVisible({ timeout: 60_000 });
    // The card lists only the 3 newest active transactions, so concurrently
    // seeded ones can displace ours — look it up via the card's search, which
    // filters server-side on transactionId.
    await page.getByRole('combobox').click();
    await page.keyboard.type(seededTransaction.transactionId);
    await expect(page.getByRole('option', { name: seededTransaction.transactionId })).toBeVisible({
      timeout: 30_000,
    });
  });

  test('E2E-014: KPI headings render even with no fixture-seeded data', async ({ page }) => {
    const overview = new OverviewPage(page);
    await overview.goto();

    await expect(overview.kpiOnlineHeading).toBeVisible({ timeout: 60_000 });
    await expect(overview.kpiActiveTransactionsHeading).toBeVisible({ timeout: 60_000 });
    await expect(overview.kpiPluginSuccessHeading).toBeVisible({ timeout: 60_000 });
    await expect(overview.kpiChargerActivityHeading).toBeVisible({ timeout: 60_000 });
  });
});
