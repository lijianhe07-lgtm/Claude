'use client';

import React, { useState } from 'react';
import { useTranslate } from '@refinedev/core';
import { Badge } from '@lib/client/components/ui/badge';
import { Checkbox } from '@lib/client/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@lib/client/components/ui/select';
import { fmtTime, useMg } from '@lib/client/mg/api';
import {
  type MgColumn,
  MgError,
  MgPage,
  MgPager,
  MgSearch,
  MgTable,
  ReloadButton,
} from '@lib/client/mg/ui';

const LIMIT = 50;

interface LogRow {
  id: string;
  at: string;
  actor_type: string;
  actor: string | null;
  sn: string | null;
  action: string;
  detail: Record<string, unknown>;
  ok: boolean;
}

const KNOWN_ACTIONS = new Set(
  (
    'bind:force_unbind fw:add fw:delete fw:set_enabled ota:auto_pause ota:create ota:failed ota:installed ota:retry ota:sent ' +
    'ota:pause ota:resume ota:cancel reclaim:approve reclaim:reject reclaim:request sn:delete sn:import sn:provision sn:set_state ' +
    'sn:update user:disable user:enable user:logout_all app:bind app:unbind app:start app:stop app:set_current app:reboot ' +
    'app:set_work_mode app:set_card app:price app:offline_ok app:share_code app:member_ctrl app:smart_stop app:delete_account ' +
    'bind:admin_bind ocpp:change_config station:purge sn:set_app brand:create brand:update brand:delete account:login ' +
    'account:create account:update account:set_password account:disable account:enable account:delete account:change_password factory:login factory:allocate factory:flash factory:label ' +
    'factory:fw_upload factory:fw_enable factory:profile_save factory:task_save factory:op_save factory:passwd factory:label_save factory:label_delete factory:code_save factory:code_delete loc:set loc:clear'
  ).split(' '),
);

const detailText = (d: Record<string, unknown>) =>
  Object.entries(d || {})
    .filter(([, v]) => v !== '' && v != null)
    .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
    .join(' · ');

export const OpLog = () => {
  const t = useTranslate();
  const [sn, setSn] = useState('');
  const [actor, setActor] = useState('');
  const [type, setType] = useState('all');
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState(1);
  const list = useMg<{ total: number; rows: LogRow[] }>('oplog/list', {
    sn: sn || undefined,
    actor: actor || undefined,
    actor_type: type === 'all' ? undefined : type,
    failed: failed || undefined,
    page,
    limit: LIMIT,
  });
  // Action names come from the backend (e.g. "sn:import"); show a translated label when we have one.
  const actionLabel = (a: string) =>
    KNOWN_ACTIONS.has(a) ? t(`MG.action.${a.replace(':', '_')}`) : a;

  const columns: MgColumn<LogRow>[] = [
    {
      key: 'at',
      title: t('MG.log.time'),
      className: 'whitespace-nowrap',
      render: (r) => fmtTime(r.at),
    },
    {
      key: 'actor',
      title: t('MG.log.actor'),
      render: (r) => (
        <span className="inline-flex items-center gap-2">
          <Badge
            variant={
              r.actor_type === 'admin' ? 'default' : r.actor_type === 'user' ? 'secondary' : 'muted'
            }
          >
            {t(`MG.actorType.${r.actor_type}`)}
          </Badge>
          {r.actor || '—'}
        </span>
      ),
    },
    {
      key: 'sn',
      title: 'SN',
      render: (r) => (r.sn ? <span className="font-mono">{r.sn}</span> : '—'),
    },
    { key: 'action', title: t('MG.log.action'), render: (r) => actionLabel(r.action) },
    {
      key: 'ok',
      title: t('MG.log.result'),
      render: (r) =>
        r.ok ? (
          <Badge variant="success">{t('MG.common.ok')}</Badge>
        ) : (
          <Badge variant="destructive">{t('MG.common.failed')}</Badge>
        ),
    },
    {
      key: 'detail',
      title: t('MG.log.detail'),
      className: 'max-w-md whitespace-normal break-all text-xs text-muted-foreground',
      render: (r) => detailText(r.detail) || '—',
    },
  ];

  return (
    <MgPage
      title={t('MG.log.title')}
      description={t('MG.log.description')}
      actions={<ReloadButton onClick={list.reload} loading={list.loading} />}
    >
      <MgError error={list.error} />
      <div className="flex flex-wrap gap-2 items-center">
        <MgSearch
          onSearch={(v) => {
            setSn(v);
            setPage(1);
          }}
          placeholder={t('MG.log.searchSn')}
          className="w-52 font-mono"
        />
        <MgSearch
          onSearch={(v) => {
            setActor(v);
            setPage(1);
          }}
          placeholder={t('MG.log.searchActor')}
          className="w-52"
        />
        <Select
          value={type}
          onValueChange={(v) => {
            setType(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('MG.common.all')}</SelectItem>
            {['admin', 'user', 'system', 'factory'].map((x) => (
              <SelectItem key={x} value={x}>
                {t(`MG.actorType.${x}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <label className="inline-flex items-center gap-2 text-sm">
          <Checkbox
            checked={failed}
            onCheckedChange={(v) => {
              setFailed(!!v);
              setPage(1);
            }}
          />
          {t('MG.log.failedOnly')}
        </label>
      </div>
      <MgTable
        columns={columns}
        rows={list.data?.rows}
        rowKey={(r) => r.id}
        loading={list.loading}
      />
      <MgPager page={page} limit={LIMIT} total={list.data?.total || 0} onPage={setPage} />
    </MgPage>
  );
};
