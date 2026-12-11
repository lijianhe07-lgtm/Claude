// SPDX-FileCopyrightText: 2025 Contributors to the CitrineOS Project
//
// SPDX-License-Identifier: Apache-2.0
'use client';

import React, { useCallback } from 'react';
import type { LocationDto } from '@citrineos/types';
import { Marker } from 'react-map-gl/maplibre';
import { MarkerIconCircle } from '@lib/client/components/map/marker-icons';

export const MapMarkerV2 = ({
  location,
  onClickAction,
}: {
  location: LocationDto;
  onClickAction: (location: LocationDto) => void;
}) => {
  const handleClick = useCallback(
    (e: { originalEvent: MouseEvent }) => {
      // Keep the map's own click handler (which closes the popup) from firing.
      e.originalEvent.stopPropagation();
      onClickAction(location);
    },
    [onClickAction, location],
  );

  return (
    <Marker
      latitude={location.coordinates.coordinates[1]!}
      longitude={location.coordinates.coordinates[0]!}
      anchor="center"
      onClick={handleClick}
    >
      <div className="cursor-pointer" data-testid={`map-marker-${location.id}`}>
        <MarkerIconCircle
          fillColor="var(--primary)"
          style={{
            width: '40px',
            height: '40px',
          }}
        />
      </div>
    </Marker>
  );
};
