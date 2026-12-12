// SPDX-FileCopyrightText: 2025 Contributors to the CitrineOS Project
//
// SPDX-License-Identifier: Apache-2.0

import { createSelector, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { RootState } from '@lib/utils/store/store';
import type { MapClientConfig } from '@lib/server/actions/map/get-map-config-action';

interface MapsState {
  mapConfig: MapClientConfig | undefined;
}

const initialState: MapsState = {
  mapConfig: undefined,
};

export const mapsSlice = createSlice({
  name: 'maps',
  initialState,
  reducers: {
    setMapConfig: (state, action: PayloadAction<MapClientConfig>) => {
      state.mapConfig = action.payload;
    },
  },
});

export const getMapConfig = createSelector(
  (state: RootState) => state.maps,
  (state) => state.mapConfig,
);

export const { setMapConfig } = mapsSlice.actions;
