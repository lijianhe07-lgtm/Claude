'use client';

import React, { useState } from 'react';
import { useTranslate } from '@refinedev/core';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@lib/client/components/ui/dialog';
import { fmtTime, useMg } from '@lib/client/mg/api';
import { AppTag } from '@lib/client/mg/app-switcher';
import { useMgSession } from '@lib/client/mg/session';
import {
  type MgColumn,
  MgError,
  MgPage,
  MgPager,
  MgSearch,
  MgTable,
  OnlineDot,
  ReloadButton,
  Stat,
  StateBadge,
} from '@lib/client/mg/ui';
import { StationManage } from './station-manage';

const LIMIT = 50;
interface Row {
  sn: string;
  app: string;
  model: string;
  sale_state: string;
  registered: boolean;
  online: boolean;
  firmware: string;
  last_seen: string | null;
  owner: string | null;
  members: number;
  decoded: { model?: string; power?: string; connector_std?: string };
}

/** Charger list for accounts limited to their own App(s): the scoped stand-in for the upstream station pages. */
export const Chargers = () => {
  const t = useTranslate();
  const { me } = useMgSession();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const summary = useMg<Record<string, number>>('sn/summary');
  const list = useMg<{ total: number; rows: Row[] }>('sn/list', { q, page, limit: LIMIT });
  const reload = () => {
    list.reload();
    summary.reload();
  };
  const multiApp = (me?.apps.length || 0) > 1;

  const columns: MgColumn<Row>[] = [
    { key: 'sn', title: 'SN', render: (r) => <span className="font-mono">{r.sn}</span> },
    ...(multiApp
      ? [{ key: 'app', title: 'App', render: (r: Row) => <AppTag code={r.app} /> }]
      : []),
    {
      key: 'model',
      title: t('MG.sn.model'),
      render: (r) => (
        <div>
          <div>{r.model || r.decoded?.model || '—'}</div>
          <div className="text-xs text-muted-foreground">
            {[r.decoded?.power, r.decoded?.connector_std].filter(Boolean).join(' · ')}
          </div>
        </div>
      ),
    },
    {
      key: 'online',
      title: t('MG.common.status'),
      render: (r) =>
        r.registered ? (
          <OnlineDot online={r.online} />
        ) : (
          <span className="text-muted-foreground">{t('MG.sn.notProvisioned')}</span>
        ),
    },
    {
      key: 'state',
      title: t('MG.sn.saleState'),
      render: (r) => <StateBadge ns="saleState" value={r.sale_state} />,
    },
    {
      key: 'owner',
      title: t('MG.sn.owner'),
      render: (r) =>
        r.owner ? (
          <span>
            {r.owner}
            {r.members > 1 && <span className="text-muted-foreground"> +{r.members - 1}</span>}
          </span>
        ) : (
          '—'
        ),
    },
    { key: 'fw', title: t('MG.sn.firmware'), render: (r) => r.firmware || '—' },
    { key: 'seen', title: t('MG.sn.lastSeen'), render: (r) => fmtTime(r.last_seen) },
  ];
  const s = summary.data;

  return (
    <MgPage
      title={t('MG.chargers.title')}
      description={t('MG.chargers.description')}
      actions={<ReloadButton onClick={reload} loading={list.loading} />}
    >
      <MgError error={list.error} />
      {s && (
        <div className="flex flex-wrap gap-3">
          <Stat label={t('MG.sn.total')} value={s.total} />
          <Stat label={t('MG.common.online')} value={s.online} />
          <Stat label={t('MG.sn.bound')} value={s.bound} />
          <Stat label={t('MG.saleState.sold')} value={s.sold} />
          <Stat label={t('MG.saleState.unsold')} value={s.unsold} />
        </div>
      )}
      <MgSearch
        onSearch={(v) => {
          setQ(v);
          setPage(1);
        }}
        placeholder={t('MG.sn.search')}
      />
      <MgTable
        columns={columns}
        rows={list.data?.rows}
        rowKey={(r) => r.sn}
        loading={list.loading}
        empty={t('MG.chargers.empty')}
        onRowClick={(r) => setOpen(r.sn)}
      />
      <MgPager page={page} limit={LIMIT} total={list.data?.total || 0} onPage={setPage} />
      <Dialog
        open={!!open}
        onOpenChange={(o) => {
          if (!o) {
            setOpen(null);
            reload();
          }
        }}
      >
        <DialogContent className="sm:max-w-5xl max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t('MG.chargers.manage')}</DialogTitle>
            <DialogDescription>{t('MG.chargers.manageHint')}</DialogDescription>
          </DialogHeader>
          {open && <StationManage sn={open} />}
        </DialogContent>
      </Dialog>
    </MgPage>
  );
};
