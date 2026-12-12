'use client';

import React, { useState } from 'react';
import { useTranslate } from '@refinedev/core';
import { Button } from '@lib/client/components/ui/button';
import { Badge } from '@lib/client/components/ui/badge';
import { fmtTime, mgCall, useMg } from '@lib/client/mg/api';
import { AppTag } from '@lib/client/mg/app-switcher';
import { useMgSession } from '@lib/client/mg/session';
import {
  ConfirmAction,
  type MgColumn,
  MgError,
  MgPage,
  MgPager,
  MgSearch,
  MgTable,
  ReloadButton,
  StateBadge,
} from '@lib/client/mg/ui';

const LIMIT = 50;

interface AppUser {
  uid: string;
  name: string;
  email: string;
  created: string;
  disabled: boolean;
  sessions: number;
  last_login: string | null;
  chargers: { sn: string; role: string; name: string }[];
  app?: string;
}

export const AppUsers = () => {
  const t = useTranslate();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [confirm, setConfirm] = useState<null | {
    u: AppUser;
    kind: 'disable' | 'enable' | 'logout';
  }>(null);
  const list = useMg<{ total: number; rows: AppUser[] }>('users/list', { q, page, limit: LIMIT });
  const { me, app: currentApp } = useMgSession();
  const showApp = (me?.apps.length || 0) > 1 && !currentApp;

  const columns: MgColumn<AppUser>[] = [
    { key: 'uid', title: 'UID', render: (u) => <span className="font-mono">{u.uid}</span> },
    {
      key: 'email',
      title: t('MG.users.account'),
      render: (u) => (
        <div>
          <div>{u.email}</div>
          {u.name && u.name !== u.email && (
            <div className="text-xs text-muted-foreground">{u.name}</div>
          )}
        </div>
      ),
    },
    ...(showApp
      ? [{ key: 'app', title: 'App', render: (u: AppUser) => <AppTag code={u.app} /> }]
      : []),
    {
      key: 'state',
      title: t('MG.common.status'),
      render: (u) =>
        u.disabled ? (
          <Badge variant="destructive">{t('MG.users.disabled')}</Badge>
        ) : (
          <Badge variant="success">{t('MG.users.active')}</Badge>
        ),
    },
    {
      key: 'chargers',
      title: t('MG.users.chargers'),
      render: (u) =>
        u.chargers.length ? (
          <ul className="space-y-1">
            {u.chargers.map((c) => (
              <li key={c.sn} className="flex items-center gap-2">
                <StateBadge ns="role" value={c.role} />
                <span className="font-mono text-xs">{c.sn}</span>
              </li>
            ))}
          </ul>
        ) : (
          '—'
        ),
    },
    { key: 'created', title: t('MG.users.registered'), render: (u) => fmtTime(u.created) },
    {
      key: 'login',
      title: t('MG.users.lastLogin'),
      render: (u) => (
        <div>
          <div>{fmtTime(u.last_login)}</div>
          <div className="text-xs text-muted-foreground">
            {t('MG.users.sessions', { n: u.sessions })}
          </div>
        </div>
      ),
    },
    {
      key: 'act',
      title: '',
      className: 'text-right whitespace-nowrap',
      render: (u) => (
        <span className="inline-flex gap-2">
          {u.sessions > 0 && (
            <Button size="sm" variant="outline" onClick={() => setConfirm({ u, kind: 'logout' })}>
              {t('MG.users.logoutAll')}
            </Button>
          )}
          {u.disabled ? (
            <Button size="sm" variant="outline" onClick={() => setConfirm({ u, kind: 'enable' })}>
              {t('MG.users.enable')}
            </Button>
          ) : (
            <Button
              size="sm"
              variant="outline"
              className="text-destructive"
              onClick={() => setConfirm({ u, kind: 'disable' })}
            >
              {t('MG.users.disable')}
            </Button>
          )}
        </span>
      ),
    },
  ];

  return (
    <MgPage
      title={t('MG.users.title')}
      description={t('MG.users.description')}
      actions={<ReloadButton onClick={list.reload} loading={list.loading} />}
    >
      <MgError error={list.error} />
      <MgSearch
        onSearch={(v) => {
          setQ(v);
          setPage(1);
        }}
        placeholder={t('MG.users.search')}
      />
      <MgTable
        columns={columns}
        rows={list.data?.rows}
        rowKey={(u) => u.uid}
        loading={list.loading}
      />
      <MgPager page={page} limit={LIMIT} total={list.data?.total || 0} onPage={setPage} />
      <ConfirmAction
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        destructive={confirm?.kind === 'disable'}
        askReason={confirm?.kind === 'disable'}
        reasonRequired
        title={confirm ? t(`MG.users.confirm.${confirm.kind}`, { email: confirm.u.email }) : ''}
        description={confirm ? t(`MG.users.hint.${confirm.kind}`) : ''}
        run={async (reason) => {
          const { u, kind } = confirm!;
          if (kind === 'logout') await mgCall('users/logout_all', { uid: u.uid });
          else
            await mgCall('users/set_disabled', {
              uid: u.uid,
              disabled: kind === 'disable',
              reason,
            });
          list.reload();
        }}
      />
    </MgPage>
  );
};
