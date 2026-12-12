// SPDX-FileCopyrightText: 2025 Contributors to the CitrineOS Project
//
// SPDX-License-Identifier: Apache-2.0
'use client';

import React, { useEffect, useRef } from 'react';
import config from '@lib/utils/config';
import { GeoPoint } from '@lib/utils/geo-point';
import { Marker, type MapLayerMouseEvent, type MapRef } from 'react-map-gl/maplibre';
import type { LocationPickerMapProps } from '@lib/client/components/map/types';
import { MarkerIconCircle } from '@lib/client/components/map/marker-icons';
import { AmazonMap } from '@lib/client/components/map/amazon-map';

export const defaultLatitude = config.defaultMapCenterLatitude;
export const defaultLongitude = config.defaultMapCenterLongitude;
const defaultZoom = 15;

/**
 * MapLocationPicker component that allows selecting a location on the map
 */
export const MapLocationPicker: React.FC<LocationPickerMapProps> = ({
  point,
  zoom = defaultZoom,
  onLocationSelect,
}) => {
  const mapRef = useRef<MapRef>(null);

  // Keep the selected point centered when it changes (address pick, manual
  // latitude/longitude input, or a click on the map).
  useEffect(() => {
    if (point) {
      mapRef.current?.easeTo({ center: [point.longitude, point.latitude], duration: 300 });
    }
  }, [point]);

  const handleMapClick = (e: MapLayerMouseEvent) => {
    onLocationSelect(new GeoPoint(e.lngLat.lat, e.lngLat.lng));
  };

  return (
    <AmazonMap
      ref={mapRef}
      initialViewState={{
        latitude: point?.latitude ?? defaultLatitude,
        longitude: point?.longitude ?? defaultLongitude,
        zoom,
      }}
      cursor="crosshair"
      onClick={handleMapClick}
    >
      {point && (
        <Marker latitude={point.latitude} longitude={point.longitude} anchor="center">
          <MarkerIconCircle
            fillColor="var(--primary)"
            style={{
              width: '40px',
              height: '40px',
            }}
          />
        </Marker>
      )}
    </AmazonMap>
  );
};
