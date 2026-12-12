// SPDX-FileCopyrightText: 2025 Contributors to the CitrineOS Project
//
// SPDX-License-Identifier: Apache-2.0
'use client';

import config from '@lib/utils/config';
import React from 'react';
import type { LocationDto } from '@citrineos/types';
import { AmazonMap } from '@lib/client/components/map/amazon-map';
import { ClusteredLocationMarkers } from '@lib/client/components/map/map-clusters';

export const LocationMapV2 = ({ locations }: { locations: LocationDto[] }) => {
  return (
    <AmazonMap
      initialViewState={{
        latitude: config.defaultMapCenterLatitude,
        longitude: config.defaultMapCenterLongitude,
        zoom: 4,
      }}
    >
      <ClusteredLocationMarkers locations={locations.filter((location) => location.coordinates)} />
    </AmazonMap>
  );
};
