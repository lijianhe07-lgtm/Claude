'use client';

import React from 'react';
import { useTranslate } from '@refinedev/core';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@lib/client/components/ui/select';
import { useMgSession } from './session';

/** Colour dot of an app (its brand colour). */
export const AppDot = ({ color }: { color?: string }) => (
  <span
    className="inline-block size-2.5 shrink-0 rounded-full bg-muted-foreground/40"
    style={color ? { background: color } : undefined}
  />
);

/**
 * Sidebar selector of the App (brand) whose data is shown. Accounts limited to one app see nothing to switch,
 * so it is hidden for them.
 */
export function AppSwitcher() {
  const t = useTranslate();
  const { me, app, setApp } = useMgSession();
  if (!me || me.apps.length + (me.can_all_apps ? 1 : 0) < 2) return null;
  return (
    <div className="px-4 pb-2">
      <Select value={app?.code ?? 'all'} onValueChange={setApp}>
        <SelectTrigger className="h-8 w-full text-sm" aria-label={t('MG.app.switch')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {(me.can_all_apps || me.apps.length > 1) && (
            <SelectItem value="all">
              <AppDot /> {t('MG.app.all')}
            </SelectItem>
          )}
          {me.apps.map((a) => (
            <SelectItem key={a.code} value={a.code}>
              <AppDot color={a.theme?.primary} /> {a.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/** Small tag with an app's name, for table cells. */
export function AppTag({ code }: { code?: string | null }) {
  const { me } = useMgSession();
  if (!code) return <span className="text-muted-foreground">—</span>;
  const a = me?.apps.find((x) => x.code === code);
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <AppDot color={a?.theme?.primary} />
      {a?.name || code}
    </span>
  );
}
