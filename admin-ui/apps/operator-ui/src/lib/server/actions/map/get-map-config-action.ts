// SPDX-FileCopyrightText: 2025 Contributors to the CitrineOS Project
//
// SPDX-License-Identifier: Apache-2.0
'use server';

import { authedAction, type ActionResult } from '@lib/utils/action-guard';
import config from '@lib/utils/config';

export interface MapClientConfig {
  /** Amazon Location API key; empty string when maps are not configured. */
  apiKey: string;
  region: string;
  style: string;
}

/**
 * Hands the Amazon Location map settings to signed-in users. The key is read
 * at runtime (not baked into the bundle) and must be restricted to the
 * deployment's referer and to geo-maps:GetTile in AWS.
 */
export async function getMapConfigAction(): Promise<ActionResult<MapClientConfig>> {
  return authedAction<MapClientConfig>(async (_session) => ({
    apiKey: config.amazonLocationApiKey,
    region: config.amazonLocationRegion,
    style: config.amazonLocationMapStyle,
  }));
}
