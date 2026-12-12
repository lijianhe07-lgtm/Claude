'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useTheme } from 'next-themes';
import { mgCall } from './api';

export interface MgApp {
  code: string;
  name: string;
  theme: { primary?: string; primary_dark?: string };
  logo: string;
}
export interface MgMe {
  account: { id: string; email: string; name: string; role: string };
  perms: string[];
  readonly: boolean;
  is_super: boolean;
  can_all_apps: boolean;
  apps: MgApp[];
  current_app: string | null;
}

/** Which page permission each sidebar section needs. `full` = the upstream CitrineOS pages. */
export const SECTION_PERM: Record<string, string> = {
  overview: 'full',
  locations: 'full',
  'charging-stations': 'full',
  'network-alerts': 'full',
  authorizations: 'full',
  transactions: 'full',
  tariffs: 'full',
  partners: 'full',
  chargers: 'stations',
  'install-map': 'stations',
  sn: 'sn',
  bindings: 'bindings',
  firmware: 'firmware',
  'app-users': 'app_users',
  'op-log': 'oplog',
  factory: 'factory',
  accounts: 'super',
  apps: 'super',
};
/** Order in which we pick the landing page for an account that cannot open /overview. */
const LANDING = [
  'overview',
  'chargers',
  'sn',
  'bindings',
  'app-users',
  'op-log',
  'firmware',
  'factory',
];

const APP_COOKIE = 'mg_app';
const readCookie = () =>
  typeof document === 'undefined'
    ? ''
    : (document.cookie.match(/(?:^|;\s*)mg_app=([a-z0-9_-]+)/)?.[1] ?? '');

interface Ctx {
  /** null while loading, or when the business API is not connected (then only the built-in admin can be logged in). */
  me: MgMe | null;
  loading: boolean;
  error: string | null;
  /** The single app the data is currently filtered to, or null for "all apps". */
  app: MgApp | null;
  setApp: (code: string | 'all') => void;
  can: (section: string) => boolean;
  landing: () => string;
  reload: () => void;
}

const MgSessionContext = createContext<Ctx>({
  me: null,
  loading: true,
  error: null,
  app: null,
  setApp: () => {},
  can: () => true,
  landing: () => '/overview',
  reload: () => {},
});

export const useMgSession = () => useContext(MgSessionContext);

/** Brand colours of the selected app, applied on top of the default (ChargeMAX) theme. */
function useBrandTheme(app: MgApp | null) {
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    const root = document.documentElement;
    const vars = [
      '--primary',
      '--primary-foreground',
      '--secondary',
      '--secondary-foreground',
      '--accent',
      '--accent-foreground',
    ];
    const clear = () => vars.forEach((v) => root.style.removeProperty(v));
    const dark = resolvedTheme === 'dark';
    const primary = dark ? app?.theme?.primary_dark || app?.theme?.primary : app?.theme?.primary;
    if (!app || app.code === 'chargemax' || !primary) {
      clear();
      return;
    }
    root.style.setProperty('--primary', primary);
    if (dark) {
      root.style.setProperty('--primary-foreground', '#06121f');
      root.style.setProperty('--secondary', `color-mix(in srgb, ${primary} 28%, #0b0f13)`);
      root.style.setProperty('--secondary-foreground', `color-mix(in srgb, ${primary} 25%, white)`);
      root.style.setProperty('--accent', `color-mix(in srgb, ${primary} 12%, #141a20)`);
      root.style.setProperty('--accent-foreground', primary);
    } else {
      root.style.setProperty('--primary-foreground', '#ffffff');
      root.style.setProperty('--secondary', `color-mix(in srgb, ${primary} 18%, white)`);
      root.style.setProperty('--secondary-foreground', `color-mix(in srgb, ${primary} 60%, black)`);
      root.style.setProperty('--accent', `color-mix(in srgb, ${primary} 8%, white)`);
      root.style.setProperty('--accent-foreground', `color-mix(in srgb, ${primary} 85%, black)`);
    }
    return clear;
  }, [app, resolvedTheme]);
}

export function MgSessionProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<MgMe | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    mgCall<MgMe>('me')
      .then((d) => {
        if (!alive) return;
        setMe(d);
        setError(null);
      })
      .catch((e: Error) => {
        if (!alive) return;
        setMe(null);
        setError(e.message);
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [tick]);

  const app = useMemo(
    () => (me?.current_app ? (me.apps.find((a) => a.code === me.current_app) ?? null) : null),
    [me],
  );
  useBrandTheme(app);

  const setApp = useCallback((code: string) => {
    if (code === readCookie() || (code === 'all' && !readCookie())) return;
    document.cookie = `${APP_COOKIE}=${code === 'all' ? '' : code}; Path=/; Max-Age=${code === 'all' ? 0 : 31536000}; SameSite=Lax`;
    // Every list on screen is filtered by the selected app: reload so nothing stale is left behind.
    window.location.reload();
  }, []);

  const can = useCallback(
    (section: string) => {
      // Business API not connected: only the built-in admin can be logged in, keep the upstream pages usable.
      if (!me) return !loading && SECTION_PERM[section] !== 'super';
      const need = SECTION_PERM[section];
      if (!need) return true;
      if (need === 'super') return me.is_super;
      // "My chargers" is the scoped replacement of the upstream station pages.
      if (section === 'chargers')
        return me.perms.includes('stations') && !me.perms.includes('full');
      return me.perms.includes(need);
    },
    [me, loading],
  );
  const landing = useCallback(() => `/${LANDING.find((s) => can(s)) ?? 'overview'}`, [can]);
  const reload = useCallback(() => setTick((t) => t + 1), []);

  const value = useMemo(
    () => ({ me, loading, error, app, setApp, can, landing, reload }),
    [me, loading, error, app, setApp, can, landing, reload],
  );
  return <MgSessionContext.Provider value={value}>{children}</MgSessionContext.Provider>;
}
