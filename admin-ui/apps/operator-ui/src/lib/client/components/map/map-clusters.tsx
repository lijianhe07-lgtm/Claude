// SPDX-FileCopyrightText: 2025 Contributors to the CitrineOS Project
//
// SPDX-License-Identifier: Apache-2.0
'use client';

import type { LocationDto } from '@citrineos/types';
import { Marker, Popup, useMap } from 'react-map-gl/maplibre';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Supercluster from 'supercluster';
import { MapMarkerV2 } from '@lib/client/components/map/map-clusters-marker';
import { ClusterIcon } from '@lib/client/components/map/marker-icons';
import { ChargingStationStatusTag } from '@lib/client/pages/charging-stations/charging-station-status-tag';
import { MenuSection } from '@lib/client/components/main-menu/main-menu';
import { useTranslate } from '@refinedev/core';
import { chargingStationPath } from '@lib/utils/resource-paths';

type LocationPointProps = { locationId: number };
type MapView = { bbox: [number, number, number, number]; zoom: number };

const lngLatOf = (location: LocationDto): [number, number] => [
  location.coordinates.coordinates[0]!,
  location.coordinates.coordinates[1]!,
];

/**
 * Location markers for a MapLibre map, clustered with supercluster. Must be
 * rendered inside a react-map-gl <Map>.
 */
export const ClusteredLocationMarkers = ({ locations }: { locations: LocationDto[] }) => {
  const [selectedLocationId, setSelectedLocationId] = useState<number | null>(null);
  const [view, setView] = useState<MapView | null>(null);
  const translate = useTranslate();

  const selectedLocation = useMemo(
    () =>
      locations && selectedLocationId
        ? (locations.find((t) => t.id === selectedLocationId) ?? null)
        : null,
    [locations, selectedLocationId],
  );

  const { current: map } = useMap();

  const index = useMemo(() => {
    const cluster = new Supercluster<LocationPointProps>({ radius: 60, maxZoom: 16 });
    cluster.load(
      locations.map((location) => ({
        type: 'Feature' as const,
        properties: { locationId: location.id! },
        geometry: { type: 'Point' as const, coordinates: lngLatOf(location) },
      })),
    );
    return cluster;
  }, [locations]);

  const locationsById = useMemo(
    () => new Map(locations.map((location) => [location.id!, location])),
    [locations],
  );

  // Track the visible area so only the clusters in view are rendered.
  useEffect(() => {
    if (!map) return;

    const update = () => {
      const bounds = map.getBounds();
      setView({
        bbox: [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()],
        zoom: Math.floor(map.getZoom()),
      });
    };
    update();
    map.on('moveend', update);
    map.on('load', update);

    return () => {
      map.off('moveend', update);
      map.off('load', update);
    };
  }, [map]);

  // Frame the locations whenever the set of locations changes (first load, search filter).
  const fittedKey = useRef<string | null>(null);
  useEffect(() => {
    if (!map || locations.length === 0) return;

    const key = locations
      .map((location) => location.id)
      .sort()
      .join(',');
    if (fittedKey.current === key) return;
    fittedKey.current = key;

    const lngs = locations.map((location) => lngLatOf(location)[0]);
    const lats = locations.map((location) => lngLatOf(location)[1]);
    map.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { padding: 60, maxZoom: 13, duration: 0 },
    );
  }, [map, locations]);

  const clusters = useMemo(
    () => (view ? index.getClusters(view.bbox, view.zoom) : []),
    [index, view],
  );

  // Close the popup when the map itself (not a marker) is clicked.
  useEffect(() => {
    if (!map) return;
    const close = () => setSelectedLocationId(null);
    map.on('click', close);
    return () => {
      map.off('click', close);
    };
  }, [map]);

  const handleInfoWindowClose = useCallback(() => {
    setSelectedLocationId(null);
  }, []);

  const handleMarkerClick = useCallback((location: LocationDto) => {
    setSelectedLocationId(location.id!);
  }, []);

  return (
    <>
      {clusters.map((feature) => {
        const [longitude, latitude] = feature.geometry.coordinates as [number, number];

        if ('cluster' in feature.properties && feature.properties.cluster) {
          const { cluster_id: clusterId, point_count: count } = feature.properties;
          return (
            <Marker
              key={`cluster-${clusterId}`}
              latitude={latitude}
              longitude={longitude}
              anchor="center"
              onClick={(e) => {
                e.originalEvent.stopPropagation();
                map?.easeTo({
                  center: [longitude, latitude],
                  zoom: index.getClusterExpansionZoom(clusterId),
                });
              }}
            >
              <div className="relative cursor-pointer" data-testid="map-cluster">
                <ClusterIcon count={count} type="mixed" color="var(--primary)" />
              </div>
            </Marker>
          );
        }

        const location = locationsById.get((feature.properties as LocationPointProps).locationId);
        return location ? (
          <MapMarkerV2 key={location.id} location={location} onClickAction={handleMarkerClick} />
        ) : null;
      })}

      {selectedLocation && (
        <Popup
          latitude={lngLatOf(selectedLocation)[1]}
          longitude={lngLatOf(selectedLocation)[0]}
          anchor="bottom"
          offset={24}
          maxWidth="320px"
          closeOnClick={false}
          onClose={handleInfoWindowClose}
        >
          <div className="min-w-30 max-h-50 overflow-auto flex flex-col gap-2 pr-4">
            <span
              className={`cursor-pointer font-semibold underline text-black hover:text-gray-500 text-lg`}
              onClick={() =>
                window.open(`/${MenuSection.LOCATIONS}/${selectedLocationId}`, '_blank')
              }
            >
              {selectedLocation.name}
            </span>
            {selectedLocation.chargingPool && selectedLocation.chargingPool.length > 0 ? (
              selectedLocation.chargingPool.map((charger) => (
                <div key={charger.id} className="border rounded-sm p-2 flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`cursor-pointer font-semibold underline text-base text-black hover:text-gray-500`}
                      onClick={() =>
                        window.open(chargingStationPath(charger.ocppConnectionName), '_blank')
                      }
                    >
                      {charger.ocppConnectionName}
                    </span>
                    <span
                      className={`${charger.isOnline ? 'text-success' : 'text-destructive'} text-xs`}
                    >
                      {charger.isOnline ? translate('Common.online') : translate('Common.offline')}
                    </span>
                  </div>
                  {charger.evses && charger.evses.length > 0 && (
                    <ChargingStationStatusTag station={charger} />
                  )}
                </div>
              ))
            ) : (
              <div className="text-black">{translate('Locations.map.noChargers')}</div>
            )}
          </div>
        </Popup>
      )}
    </>
  );
};
