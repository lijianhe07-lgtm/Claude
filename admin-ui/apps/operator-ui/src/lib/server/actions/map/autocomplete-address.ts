// SPDX-FileCopyrightText: 2025 Contributors to the CitrineOS Project
//
// SPDX-License-Identifier: Apache-2.0
'use server';

import { type ActionResult, authedAction } from '@lib/utils/action-guard';
import { amazonPlacesFetch } from '@lib/server/actions/map/amazon-location';

export interface PlacePrediction {
  place_id: string;
  description: string;
  structured_formatting?: {
    main_text: string;
    secondary_text: string;
  };
}

const COUNTRY_CODE_REGEX = /^[A-Za-z]{2,3}$/;

/**
 * Autocomplete for addresses globally, with optional country filtering.
 * Uses Amazon Location Service Places v2 Autocomplete.
 */
export async function autocompleteAddress(
  input: string,
  country?: string,
  _sessionToken?: string,
): Promise<ActionResult<PlacePrediction[]>> {
  return authedAction<PlacePrediction[]>(async (_session) => {
    if (!input) throw new Error('Missing input for autocomplete');

    const body: Record<string, unknown> = {
      QueryText: input.slice(0, 200),
      MaxResults: 5,
    };

    if (country && COUNTRY_CODE_REGEX.test(country)) {
      body.Filter = { IncludeCountries: [country.toUpperCase()] };
    }

    const response = await amazonPlacesFetch('autocomplete', {
      method: 'POST',
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Failed to fetch autocomplete suggestions due to error:', errorText);
      throw new Error('Failed to fetch autocomplete suggestions');
    }

    const data = await response.json();

    return (data.ResultItems || [])
      .filter((item: any) => item.PlaceId)
      .map((item: any) => {
        const label: string = item.Address?.Label || item.Title || '';
        const [mainText, ...rest] = label.split(',');
        return {
          place_id: item.PlaceId,
          description: label,
          structured_formatting: {
            main_text: mainText.trim(),
            secondary_text: rest.join(',').trim(),
          },
        };
      });
  });
}
