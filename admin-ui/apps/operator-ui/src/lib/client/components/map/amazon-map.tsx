// SPDX-FileCopyrightText: 2026 Contributors to the CitrineOS Project
//
// SPDX-License-Identifier: Apache-2.0
'use client';

import 'maplibre-gl/dist/maplibre-gl.css';

import React, { useEffect } from 'react';
import { Map, NavigationControl, type MapProps, type MapRef } from 'react-map-gl/maplibre';
import { useDispatch, useSelector } from 'react-redux';
import { useTheme } from 'next-themes';
import { useTranslate } from '@refinedev/core';
import { Skeleton } from '@lib/client/components/ui/skeleton';
import { MapErrorBoundary } from '@lib/client/components/map/map-error-boundary';
import {
  getMapConfigAction,
  type MapClientConfig,
} from '@lib/server/actions/map/get-map-config-action';
import { getMapConfig, setMapConfig } from '@lib/utils/store/maps-slice';

const emptyConfig: MapClientConfig = { apiKey: '', region: '', style: '' };

/** Loads the Amazon Location settings once per session; undefined while loading. */
export const useMapConfig = (): MapClientConfig | undefined => {
  const dispatch = useDispatch();
  const mapConfig = useSelector(getMapConfig);

  useEffect(() => {
    if (mapConfig === undefined) {
      getMapConfigAction()
        .then((result) => dispatch(setMapConfig(result.success ? result.data : emptyConfig)))
        .catch(() => dispatch(setMapConfig(emptyConfig)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return mapConfig;
};

export const buildMapStyleUrl = (mapConfig: MapClientConfig, dark: boolean): string =>
  `https://maps.geo.${mapConfig.region}.amazonaws.com/v2/styles/${encodeURIComponent(
    mapConfig.style,
  )}/descriptor?key=${encodeURIComponent(mapConfig.apiKey)}&color-scheme=${dark ? 'Dark' : 'Light'}`;

/**
 * MapLibre GL map rendered with Amazon Location Service tiles. Children are
 * react-map-gl components (Marker, Popup, ...).
 */
export const AmazonMap: React.FC<Omit<MapProps, 'mapStyle'> & { ref?: React.Ref<MapRef> }> = ({
  children,
  ...props
}) => {
  const mapConfig = useMapConfig();
  const { resolvedTheme } = useTheme();
  const translate = useTranslate();

  if (mapConfig === undefined) {
    return <Skeleton className="size-full" />;
  }

  if (!mapConfig.apiKey) {
    return (
      <div className="size-full min-h-40 flex items-center justify-center rounded-md border border-dashed text-sm text-muted-foreground">
        {translate('Locations.map.notConfigured')}
      </div>
    );
  }

  const dark = resolvedTheme === 'dark';
  // Hybrid and Satellite have no dark variant.
  const supportsDark = mapConfig.style === 'Standard' || mapConfig.style === 'Monochrome';

  return (
    <div className="size-full min-h-40">
      <MapErrorBoundary fallback={<Skeleton className="size-full" />}>
        <Map
          cooperativeGestures
          attributionControl={{ compact: true }}
          style={{ width: '100%', height: '100%' }}
          {...props}
          mapStyle={buildMapStyleUrl(mapConfig, dark && supportsDark)}
        >
          <NavigationControl showCompass={false} position="bottom-right" />
          {children}
        </Map>
      </MapErrorBoundary>
    </div>
  );
};
