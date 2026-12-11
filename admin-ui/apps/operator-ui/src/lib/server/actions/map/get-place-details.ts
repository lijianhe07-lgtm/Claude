// SPDX-FileCopyrightText: 2025 Contributors to the CitrineOS Project
//
// SPDX-License-Identifier: Apache-2.0
'use server';

import { authedAction, type ActionResult } from '@lib/utils/action-guard';
import { amazonPlacesFetch } from '@lib/server/actions/map/amazon-location';

export interface PlaceDetailsResponse {
  id: string;
  formattedAddress: string;
  /** Street line as locally formatted, e.g. "Alexanderplatz 1" or "1600 Amphitheatre Pkwy". */
  streetAddress: string;
  city: string;
  state: string;
  postalCode: string;
  /** ISO 3166-1 alpha-2 */
  countryCode: string;
  countryName: string;
  location: {
    latitude: number;
    longitude: number;
  };
}

// Amazon Location place IDs are opaque URL-safe base64-like strings.
// Reject anything that doesn't match before it touches the URL.
const PLACE_ID_REGEX = /^[A-Za-z0-9_=-]{1,500}$/;

export async function getPlaceDetails(
  placeId: string,
  _sessionToken?: string,
): Promise<ActionResult<PlaceDetailsResponse>> {
  return authedAction(async (_session) => {
    if (!placeId) {
      throw new Error('Place ID is required');
    }

    if (!PLACE_ID_REGEX.test(placeId)) {
      throw new Error('Invalid place ID');
    }

    let response: Response;
    try {
      response = await amazonPlacesFetch(`place/${encodeURIComponent(placeId)}`, {
        method: 'GET',
      });
    } catch (err) {
      console.error('Network error fetching place details:', err);
      throw new Error('Failed to fetch place details');
    }

    if (!response.ok) {
      console.error('Amazon Location Places error:', response.status, await response.text());
      throw new Error('Failed to fetch place details');
    }

    const data = await response.json();
    const address = data.Address ?? {};
    const position: [number, number] | undefined = data.Position;

    if (!position || position.length < 2) {
      throw new Error('Place has no coordinates');
    }

    const label: string = address.Label || data.Title || '';
    const street: string = address.Street || '';
    const number: string = address.AddressNumber || '';
    // The first segment of the label carries the locally correct ordering of
    // street and house number; fall back to "street number" if it is not a street line.
    const labelFirst = label.split(',')[0]?.trim() ?? '';
    const streetAddress =
      street && labelFirst.includes(street) ? labelFirst : `${street} ${number}`.trim();

    return {
      id: data.PlaceId,
      formattedAddress: label,
      streetAddress,
      city: address.Locality || address.District || address.SubRegion?.Name || '',
      state: address.Region?.Name || address.SubRegion?.Name || '',
      postalCode: address.PostalCode || '',
      countryCode: address.Country?.Code2 || '',
      countryName: address.Country?.Name || '',
      location: {
        latitude: position[1],
        longitude: position[0],
      },
    };
  });
}
