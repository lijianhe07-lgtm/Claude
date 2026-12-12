'use client';

import React, { useState } from 'react';
import { useTranslate } from '@refinedev/core';
import { Button } from '@lib/client/components/ui/button';
import { Badge } from '@lib/client/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@lib/client/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@lib/client/components/ui/select';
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
  OnlineDot,
  ReloadButton,
  StateBadge,
} from '@lib/client/mg/ui';

const LIMIT = 30;

interface Member {
  uid: string;
  email: string;
  name: string;
  role: string;
  enable: boolean;
  exp: string | null;
  kwh_limit: number;
}
interface BindRow {
  app?: string;
  sn: string;
  model: string;
  gen: string;
  online: boolean;
  active_share_codes: number;
  members: Member[];
}
interface Reclaim {
  id: string;
  sn: string;
  email: string | null;
  reason: string;
  state: string;
  created: string;
  decided_by: string | null;
  decided_at: string | null;
  note: string;
  current_owner: string | null;
}

export const Bindings = () => {
  const t = useTranslate();
  const [tab, setTab] = useState('binds');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [rState, setRState] = useState('pending');
  const [rPage, setRPage] = useState(1);
  const [unbind, setUnbind] = useState<null | { sn: string; member?: Member }>(null);
  const [decide, setDecide] = useState<null | { r: Reclaim; approve: boolean }>(null);

  const binds = useMg<{ total: number; rows: BindRow[] }>('binds/list', { q, page, limit: LIMIT });
  const reclaims = useMg<{ total: number; pending: number; rows: Reclaim[] }>('reclaims/list', {
    state: rState === 'all' ? undefined : rState,
    page: rPage,
    limit: LIMIT,
  });
  const reload = () => {
    binds.reload();
    reclaims.reload();
  };
  const { me, app: currentApp } = useMgSession();
  const showApp = (me?.apps.length || 0) > 1 && !currentApp;

  const bindCols: MgColumn<BindRow>[] = [
    {
      key: 'sn',
      title: 'SN',
      render: (r) => (
        <div>
          <div className="font-mono">{r.sn}</div>
          <div className="text-xs text-muted-foreground">{r.model || '—'}</div>
        </div>
      ),
    },
    ...(showApp
      ? [{ key: 'app', title: 'App', render: (r: BindRow) => <AppTag code={r.app} /> }]
      : []),
    { key: 'online', title: t('MG.common.status'), render: (r) => <OnlineDot online={r.online} /> },
    {
      key: 'members',
      title: t('MG.binds.members'),
      render: (r) => (
        <ul className="space-y-1">
          {r.members.map((m) => (
            <li key={m.uid} className="flex flex-wrap items-center gap-2">
              <StateBadge ns="role" value={m.role} />
              <span>{m.email}</span>
              {!m.enable && <Badge variant="muted">{t('MG.binds.chargingOff')}</Badge>}
              {m.exp && (
                <span className="text-xs text-muted-foreground">
                  {t('MG.binds.until', { time: fmtTime(m.exp) })}
                </span>
              )}
              {m.kwh_limit > 0 && (
                <span className="text-xs text-muted-foreground">≤ {m.kwh_limit} kWh</span>
              )}
              {m.role !== 'owner' && (
                <Button
                  size="xs"
                  variant="ghost"
                  className="text-destructive px-2"
                  onClick={() => setUnbind({ sn: r.sn, member: m })}
                >
                  {t('MG.binds.remove')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      ),
    },
    {
      key: 'codes',
      title: t('MG.binds.shareCodes'),
      render: (r) => r.active_share_codes || '—',
    },
    {
      key: 'act',
      title: '',
      className: 'text-right',
      render: (r) => (
        <Button size="sm" variant="outline" onClick={() => setUnbind({ sn: r.sn })}>
          {t('MG.binds.forceUnbind')}
        </Button>
      ),
    },
  ];

  const reclaimCols: MgColumn<Reclaim>[] = [
    { key: 'at', title: t('MG.reclaim.submitted'), render: (r) => fmtTime(r.created) },
    { key: 'sn', title: 'SN', render: (r) => <span className="font-mono">{r.sn}</span> },
    { key: 'who', title: t('MG.reclaim.applicant'), render: (r) => r.email || '—' },
    { key: 'owner', title: t('MG.reclaim.currentOwner'), render: (r) => r.current_owner || '—' },
    {
      key: 'reason',
      title: t('MG.reclaim.reason'),
      className: 'max-w-xs whitespace-normal',
      render: (r) => r.reason || '—',
    },
    {
      key: 'state',
      title: t('MG.common.status'),
      render: (r) => (
        <div>
          <StateBadge ns="reclaimState" value={r.state} />
          {r.decided_by && (
            <div className="text-xs text-muted-foreground mt-1">
              {r.decided_by} · {fmtTime(r.decided_at)}
              {r.note && ` · ${r.note}`}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'act',
      title: '',
      className: 'text-right whitespace-nowrap',
      render: (r) =>
        r.state === 'pending' && (
          <span className="inline-flex gap-2">
            <Button size="sm" onClick={() => setDecide({ r, approve: true })}>
              {t('MG.reclaim.approve')}
            </Button>
            <Button size="sm" variant="outline" onClick={() => setDecide({ r, approve: false })}>
              {t('MG.reclaim.reject')}
            </Button>
          </span>
        ),
    },
  ];

  return (
    <MgPage
      title={t('MG.binds.title')}
      description={t('MG.binds.description')}
      actions={<ReloadButton onClick={reload} loading={binds.loading || reclaims.loading} />}
    >
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="binds">{t('MG.binds.tabBinds')}</TabsTrigger>
          <TabsTrigger value="reclaims">
            {t('MG.binds.tabReclaims')}
            {!!reclaims.data?.pending && (
              <Badge variant="destructive" className="ml-1.5">
                {reclaims.data.pending}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="binds" className="flex flex-col gap-4 mt-3">
          <MgError error={binds.error} />
          <MgSearch
            onSearch={(v) => {
              setQ(v);
              setPage(1);
            }}
            placeholder={t('MG.binds.search')}
          />
          <MgTable
            columns={bindCols}
            rows={binds.data?.rows}
            rowKey={(r) => r.sn}
            loading={binds.loading}
          />
          <MgPager page={page} limit={LIMIT} total={binds.data?.total || 0} onPage={setPage} />
        </TabsContent>
        <TabsContent value="reclaims" className="flex flex-col gap-4 mt-3">
          <MgError error={reclaims.error} />
          <p className="text-sm text-muted-foreground">{t('MG.reclaim.hint')}</p>
          <Select
            value={rState}
            onValueChange={(v) => {
              setRState(v);
              setRPage(1);
            }}
          >
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {['pending', 'approved', 'rejected'].map((x) => (
                <SelectItem key={x} value={x}>
                  {t(`MG.reclaimState.${x}`)}
                </SelectItem>
              ))}
              <SelectItem value="all">{t('MG.common.all')}</SelectItem>
            </SelectContent>
          </Select>
          <MgTable
            columns={reclaimCols}
            rows={reclaims.data?.rows}
            rowKey={(r) => r.id}
            loading={reclaims.loading}
            empty={t('MG.reclaim.empty')}
          />
          <MgPager page={rPage} limit={LIMIT} total={reclaims.data?.total || 0} onPage={setRPage} />
        </TabsContent>
      </Tabs>

      <ConfirmAction
        open={!!unbind}
        onOpenChange={(o) => !o && setUnbind(null)}
        destructive
        askReason
        reasonRequired
        title={
          unbind?.member
            ? t('MG.binds.confirmRemove', { email: unbind.member.email })
            : t('MG.binds.confirmUnbind', { sn: unbind?.sn || '' })
        }
        description={unbind?.member ? t('MG.binds.removeHint') : t('MG.binds.unbindHint')}
        run={async (reason) => {
          await mgCall('binds/force_unbind', { sn: unbind!.sn, uid: unbind!.member?.uid, reason });
          reload();
        }}
      />
      <ConfirmAction
        open={!!decide}
        onOpenChange={(o) => !o && setDecide(null)}
        destructive={decide?.approve}
        askReason
        reasonRequired
        confirmLabel={decide?.approve ? t('MG.reclaim.approve') : t('MG.reclaim.reject')}
        title={
          decide?.approve
            ? t('MG.reclaim.confirmApprove', { sn: decide.r.sn })
            : t('MG.reclaim.confirmReject', { sn: decide?.r.sn || '' })
        }
        description={
          decide?.approve
            ? t('MG.reclaim.approveHint', {
                applicant: decide.r.email || '—',
                owner: decide.r.current_owner || '—',
              })
            : t('MG.reclaim.rejectHint')
        }
        run={async (note) => {
          await mgCall('reclaims/decide', { id: decide!.r.id, approve: decide!.approve, note });
          reload();
        }}
      />
    </MgPage>
  );
};
