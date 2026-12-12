'use client';

import React, { useMemo, useState } from 'react';
import { useTranslate } from '@refinedev/core';
import { Download, KeyRound, ScanLine, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@lib/client/components/ui/button';
import { Checkbox } from '@lib/client/components/ui/checkbox';
import { Input } from '@lib/client/components/ui/input';
import { Textarea } from '@lib/client/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@lib/client/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@lib/client/components/ui/select';
import { downloadCsv, fmtTime, mgCall, useMg } from '@lib/client/mg/api';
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
  Stat,
  StateBadge,
  useMgAction,
  useMgErrorText,
} from '@lib/client/mg/ui';

const LIMIT = 50;
const SALE_STATES = ['unsold', 'sold', 'sample', 'scrapped'] as const;

interface SnRow {
  sn: string;
  app: string;
  gen: string;
  model: string;
  fw_type: string | null;
  sale_state: string;
  sold_at: string | null;
  batch: string;
  note: string;
  has_devkey: boolean;
  registered: boolean;
  online: boolean;
  firmware: string;
  last_seen: string | null;
  owner: string | null;
  members: number;
  decoded: Decoded;
}
interface Decoded {
  sn: string;
  format: string;
  valid: boolean;
  error?: string;
  class_name?: string;
  model?: string;
  power?: string;
  connector_std?: string;
  connector_form?: string;
  comm?: string;
  fw_type?: string;
  dlb?: string;
  input_plug?: string | null;
  prod_date?: string;
  serial?: number;
  sample?: boolean;
}

/** Split pasted text / CSV into rows. First column = SN; optional 2nd = model, 3rd = note. */
function parseSnText(text: string) {
  return text
    .split(/\r?\n/)
    .map((line) => line.split(/[,;\t]/).map((c) => c.trim().replace(/^"|"$/g, '')))
    .filter((c) => c[0] && /^[0-9A-Za-z][0-9A-Za-z \-_.]*$/.test(c[0]) && /\d/.test(c[0]))
    .map((c) => ({ sn: c[0], model: c[1] || '', note: c[2] || '' }));
}

export const SnManagement = () => {
  const t = useTranslate();
  const act = useMgAction();
  const [q, setQ] = useState('');
  const [state, setState] = useState('all');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [importOpen, setImportOpen] = useState(false);
  const [decodeOpen, setDecodeOpen] = useState(false);
  const [detailSn, setDetailSn] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<
    | null
    | { kind: 'state'; value: string }
    | { kind: 'provision' }
    | { kind: 'delete' }
    | { kind: 'app'; value: string }
  >(null);
  const { me, app: currentApp } = useMgSession();
  const apps = me?.apps || [];
  // Moving chargers between apps is for accounts that are not limited to certain apps.
  const canMoveApp = !!me?.can_all_apps && apps.length > 1 && !me.readonly;
  const [creds, setCreds] = useState<any[] | null>(null);

  const summary = useMg<Record<string, number>>('sn/summary');
  const list = useMg<{ total: number; rows: SnRow[] }>('sn/list', {
    q,
    sale_state: state === 'all' ? undefined : state,
    page,
    limit: LIMIT,
  });
  const reload = () => {
    list.reload();
    summary.reload();
  };
  const rows = list.data?.rows || [];
  const sns = [...selected];
  const allOnPage = rows.length > 0 && rows.every((r) => selected.has(r.sn));
  const toggle = (sn: string, on: boolean) =>
    setSelected((s) => {
      const n = new Set(s);
      if (on) n.add(sn);
      else n.delete(sn);
      return n;
    });

  const columns: MgColumn<SnRow>[] = [
    {
      key: 'sel',
      className: 'w-8',
      title: (
        <Checkbox
          checked={allOnPage}
          onCheckedChange={(v) =>
            setSelected((s) => {
              const n = new Set(s);
              rows.forEach((r) => (v ? n.add(r.sn) : n.delete(r.sn)));
              return n;
            })
          }
          aria-label={t('MG.common.selectAll')}
        />
      ),
      render: (r) => (
        <span onClick={(e) => e.stopPropagation()}>
          <Checkbox checked={selected.has(r.sn)} onCheckedChange={(v) => toggle(r.sn, !!v)} />
        </span>
      ),
    },
    {
      key: 'sn',
      title: 'SN',
      render: (r) => <span className="font-mono">{r.sn}</span>,
    },
    {
      key: 'model',
      title: t('MG.sn.model'),
      render: (r) => (
        <div>
          <div>{r.model || r.decoded.model || '—'}</div>
          <div className="text-xs text-muted-foreground">
            {[r.decoded.power, r.decoded.connector_std].filter(Boolean).join(' · ')}
          </div>
        </div>
      ),
    },
    {
      key: 'fw',
      title: t('MG.sn.fwType'),
      render: (r) => (r.fw_type ? t(`MG.fwType.${r.fw_type}`) : t('MG.fwType.legacy')),
    },
    ...(apps.length > 1 && !currentApp
      ? [{ key: 'app', title: 'App', render: (r: SnRow) => <AppTag code={r.app} /> }]
      : []),
    { key: 'batch', title: t('MG.sn.batch'), render: (r) => r.batch || '—' },
    {
      key: 'state',
      title: t('MG.sn.saleState'),
      render: (r) => <StateBadge ns="saleState" value={r.sale_state} />,
    },
    {
      key: 'prov',
      title: t('MG.sn.provisioned'),
      render: (r) =>
        r.registered ? (
          <OnlineDot online={r.online} />
        ) : (
          <span className="text-muted-foreground">{t('MG.sn.notProvisioned')}</span>
        ),
    },
    { key: 'owner', title: t('MG.sn.owner'), render: (r) => r.owner || '—' },
    { key: 'fwv', title: t('MG.sn.firmware'), render: (r) => r.firmware || '—' },
  ];

  const runConfirm = async () => {
    if (!confirm) return;
    if (confirm.kind === 'state') {
      const r = await mgCall('sn/set_state', { sns, sale_state: confirm.value });
      toast.success(t('MG.sn.stateChanged', { n: r.changed }));
    } else if (confirm.kind === 'app') {
      const r = await mgCall('sn/set_app', { sns, app: confirm.value });
      toast.success(t('MG.sn.appChanged', { n: r.changed }));
    } else if (confirm.kind === 'provision') {
      const r = await mgCall('sn/provision', { sns });
      setCreds(r.items);
    } else {
      const r = await mgCall('sn/delete', { sns });
      toast.success(t('MG.sn.deleted', { n: r.deleted, kept: r.kept }));
    }
    setSelected(new Set());
    reload();
  };

  const s = summary.data;
  return (
    <MgPage
      title={t('MG.sn.title')}
      description={t('MG.sn.description')}
      actions={
        <>
          <Button variant="outline" size="sm" onClick={() => setDecodeOpen(true)}>
            <ScanLine /> {t('MG.sn.decode')}
          </Button>
          <Button size="sm" onClick={() => setImportOpen(true)}>
            <Upload /> {t('MG.sn.import')}
          </Button>
          <ReloadButton onClick={reload} loading={list.loading} />
        </>
      }
    >
      <MgError error={list.error} />
      {s && (
        <div className="flex flex-wrap gap-3">
          <Stat label={t('MG.sn.total')} value={s.total} />
          <Stat label={t('MG.saleState.unsold')} value={s.unsold} />
          <Stat label={t('MG.saleState.sold')} value={s.sold} />
          <Stat label={t('MG.sn.bound')} value={s.bound} />
          <Stat label={t('MG.common.online')} value={s.online} />
          <Stat label={t('MG.saleState.sample')} value={s.sample} />
          <Stat label={t('MG.saleState.scrapped')} value={s.scrapped} />
        </div>
      )}
      <div className="flex flex-wrap gap-2 items-center">
        <MgSearch
          onSearch={(v) => {
            setQ(v);
            setPage(1);
          }}
          placeholder={t('MG.sn.search')}
        />
        <Select
          value={state}
          onValueChange={(v) => {
            setState(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('MG.common.all')}</SelectItem>
            {SALE_STATES.map((x) => (
              <SelectItem key={x} value={x}>
                {t(`MG.saleState.${x}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {sns.length > 0 && (
          <div className="flex flex-wrap gap-2 items-center ml-auto">
            <span className="text-sm text-muted-foreground">
              {t('MG.common.selected', { n: sns.length })}
            </span>
            <Button
              size="sm"
              variant="success"
              onClick={() => setConfirm({ kind: 'state', value: 'sold' })}
            >
              {t('MG.sn.markSold')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setConfirm({ kind: 'state', value: 'unsold' })}
            >
              {t('MG.sn.markUnsold')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setConfirm({ kind: 'state', value: 'scrapped' })}
            >
              {t('MG.sn.markScrapped')}
            </Button>
            <Button size="sm" variant="outline" onClick={() => setConfirm({ kind: 'provision' })}>
              <KeyRound /> {t('MG.sn.provision')}
            </Button>
            {canMoveApp && (
              <Select value="" onValueChange={(v) => setConfirm({ kind: 'app', value: v })}>
                <SelectTrigger className="h-8 w-36" aria-label={t('MG.sn.moveApp')}>
                  <SelectValue placeholder={t('MG.sn.moveApp')} />
                </SelectTrigger>
                <SelectContent>
                  {apps.map((a) => (
                    <SelectItem key={a.code} value={a.code}>
                      {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Button size="sm" variant="ghost" onClick={() => setConfirm({ kind: 'delete' })}>
              {t('MG.common.delete')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              {t('MG.common.clear')}
            </Button>
          </div>
        )}
      </div>
      <MgTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.sn}
        loading={list.loading}
        empty={t('MG.sn.empty')}
        onRowClick={(r) => setDetailSn(r.sn)}
      />
      <MgPager page={page} limit={LIMIT} total={list.data?.total || 0} onPage={setPage} />

      <ConfirmAction
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        destructive={
          confirm?.kind === 'delete' || (confirm?.kind === 'state' && confirm.value === 'scrapped')
        }
        title={
          confirm?.kind === 'state'
            ? t('MG.sn.confirmState', { n: sns.length, state: t(`MG.saleState.${confirm.value}`) })
            : confirm?.kind === 'app'
              ? t('MG.sn.confirmApp', {
                  n: sns.length,
                  app: apps.find((a) => a.code === confirm.value)?.name || confirm.value,
                })
              : confirm?.kind === 'provision'
                ? t('MG.sn.confirmProvision', { n: sns.length })
                : t('MG.sn.confirmDelete', { n: sns.length })
        }
        description={
          confirm?.kind === 'state'
            ? t(`MG.sn.stateHint.${confirm.value}`)
            : confirm?.kind === 'app'
              ? t('MG.sn.appHint')
              : confirm?.kind === 'provision'
                ? t('MG.sn.provisionHint')
                : t('MG.sn.deleteHint')
        }
        run={runConfirm}
      />
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} onDone={reload} />
      <DecodeDialog open={decodeOpen} onOpenChange={setDecodeOpen} />
      <CredentialsDialog items={creds} onClose={() => setCreds(null)} />
      <DetailDialog
        sn={detailSn}
        onClose={() => setDetailSn(null)}
        onSave={async (body) => {
          if (await act('sn/update', body)) reload();
        }}
      />
    </MgPage>
  );
};

function DecodedView({ d }: { d: Decoded }) {
  const t = useTranslate();
  if (!d.valid) return <p className="text-sm text-destructive">{d.error || t('MG.sn.invalid')}</p>;
  if (d.format !== 'v2')
    return <p className="text-sm text-muted-foreground">{t('MG.sn.legacyFormat')}</p>;
  const items: [string, React.ReactNode][] = [
    [t('MG.sn.class'), d.class_name],
    [t('MG.sn.model'), d.model],
    [t('MG.sn.power'), d.power],
    [t('MG.sn.connector'), [d.connector_std, d.connector_form].filter(Boolean).join(' · ')],
    [t('MG.sn.comm'), d.comm],
    [t('MG.sn.dlb'), [d.dlb, d.input_plug].filter(Boolean).join(' · ')],
    [t('MG.sn.prodDate'), d.prod_date],
    [t('MG.sn.serial'), `${d.serial}${d.sample ? ` (${t('MG.saleState.sample')})` : ''}`],
  ];
  return (
    <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-1.5 text-sm">
      {items.map(([k, v]) => (
        <React.Fragment key={k}>
          <dt className="text-muted-foreground">{k}</dt>
          <dd>{v || '—'}</dd>
        </React.Fragment>
      ))}
    </dl>
  );
}

function DecodeDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const t = useTranslate();
  const [sn, setSn] = useState('');
  const clean = sn.replace(/[\s-]/g, '');
  const res = useMg<Decoded>(open && clean.length >= 9 ? 'sn/decode' : null, { sn: clean });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('MG.sn.decode')}</DialogTitle>
          <DialogDescription>{t('MG.sn.decodeHint')}</DialogDescription>
        </DialogHeader>
        <Input
          value={sn}
          onChange={(e) => setSn(e.target.value)}
          placeholder="1104137407090276"
          className="font-mono"
          autoFocus
        />
        {clean.length >= 9 && res.data && <DecodedView d={res.data} />}
        <MgError error={res.error} />
      </DialogContent>
    </Dialog>
  );
}

function ImportDialog({
  open,
  onOpenChange,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onDone: () => void;
}) {
  const t = useTranslate();
  const errText = useMgErrorText();
  const [text, setText] = useState('');
  const [batch, setBatch] = useState('');
  const [saleState, setSaleState] = useState('unsold');
  const { me, app: currentApp } = useMgSession();
  const apps = me?.apps || [];
  const [appPick, setAppPick] = useState('');
  const appCode = appPick || currentApp?.code || apps[0]?.code || '';
  const [check, setCheck] = useState<any | null>(null);
  const [busy, setBusy] = useState(false);
  const rows = useMemo(() => parseSnText(text), [text]);

  const run = async (dry: boolean) => {
    setBusy(true);
    try {
      const r = await mgCall('sn/import', {
        rows,
        batch: batch.trim(),
        app: appCode || undefined,
        sale_state: saleState,
        dry_run: dry,
      });
      if (dry) setCheck(r);
      else {
        toast.success(t('MG.sn.imported', { n: r.new, existing: r.existing }));
        setText('');
        setCheck(null);
        onOpenChange(false);
        onDone();
      }
    } catch (e: any) {
      toast.error(errText(String(e?.message || e)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('MG.sn.import')}</DialogTitle>
          <DialogDescription>{t('MG.sn.importHint')}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2 items-center">
          <label className="text-sm">
            <span className="sr-only">{t('MG.sn.chooseFile')}</span>
            <input
              type="file"
              accept=".csv,.txt,text/csv,text/plain"
              className="text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-background file:px-3 file:py-1.5 file:text-sm"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) {
                  setText(await f.text());
                  setCheck(null);
                }
              }}
            />
          </label>
        </div>
        <Textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setCheck(null);
          }}
          placeholder={t('MG.sn.importPlaceholder')}
          className="font-mono h-40"
        />
        <div className="flex flex-wrap gap-3 items-center">
          <Input
            value={batch}
            onChange={(e) => setBatch(e.target.value)}
            placeholder={t('MG.sn.batchPlaceholder')}
            className="w-56"
            maxLength={64}
          />
          {apps.length > 1 && (
            <Select
              value={appCode}
              onValueChange={(v) => {
                setAppPick(v);
                setCheck(null);
              }}
            >
              <SelectTrigger className="w-40" aria-label="App">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {apps.map((a) => (
                  <SelectItem key={a.code} value={a.code}>
                    {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Select value={saleState} onValueChange={setSaleState}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="unsold">{t('MG.sn.importAsUnsold')}</SelectItem>
              <SelectItem value="sold">{t('MG.sn.importAsSold')}</SelectItem>
            </SelectContent>
          </Select>
          <span className="text-sm text-muted-foreground">
            {t('MG.sn.rowsDetected', { n: rows.length })}
          </span>
        </div>
        {check && (
          <div className="rounded-md border border-border p-3 text-sm space-y-2">
            <div>
              {t('MG.sn.checkResult', {
                valid: check.valid,
                fresh: check.new,
                existing: check.existing,
                invalid: check.invalid,
              })}
            </div>
            {check.errors?.length > 0 && (
              <ul className="max-h-32 overflow-y-auto text-destructive font-mono text-xs">
                {check.errors.map((e: any) => (
                  <li key={e.line}>
                    {t('MG.sn.line', { n: e.line })} {e.sn} · {e.error}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={busy || !rows.length} onClick={() => run(true)}>
            {t('MG.sn.checkOnly')}
          </Button>
          <Button disabled={busy || !check || !check.valid} onClick={() => run(false)}>
            {t('MG.sn.importN', { n: check?.valid || 0 })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** One-time display of OCPP passwords / device keys right after provisioning. */
function CredentialsDialog({ items, onClose }: { items: any[] | null; onClose: () => void }) {
  const t = useTranslate();
  if (!items) return null;
  const exportCsv = () =>
    downloadCsv(
      `chargemax-provision-${new Date().toISOString().slice(0, 10)}.csv`,
      ['sn', 'ocpp_url', 'ocpp_password', 'devkey', 'error'],
      items.map((i) => [
        i.sn,
        i.ocpp_url || '',
        i.ocpp_password || '',
        i.devkey || '',
        i.error || '',
      ]),
    );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t('MG.sn.credsTitle')}</DialogTitle>
          <DialogDescription>{t('MG.sn.credsHint')}</DialogDescription>
        </DialogHeader>
        <div className="max-h-80 overflow-auto rounded-md border border-border">
          <table className="w-full text-xs font-mono">
            <thead className="bg-secondary text-left">
              <tr>
                <th className="p-2">SN</th>
                <th className="p-2">{t('MG.sn.ocppPassword')}</th>
                <th className="p-2">{t('MG.sn.devkey')}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.sn} className="border-t border-border align-top">
                  <td className="p-2">{i.sn}</td>
                  {i.error ? (
                    <td className="p-2 text-destructive" colSpan={2}>
                      {i.error}
                    </td>
                  ) : (
                    <>
                      <td className="p-2 break-all">{i.ocpp_password}</td>
                      <td className="p-2 break-all">{i.devkey || '—'}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={exportCsv}>
            <Download /> {t('MG.sn.exportCsv')}
          </Button>
          <Button onClick={onClose}>{t('MG.sn.credsClose')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DetailDialog({
  sn,
  onClose,
  onSave,
}: {
  sn: string | null;
  onClose: () => void;
  onSave: (body: { sn: string; batch: string; note: string }) => Promise<void>;
}) {
  const t = useTranslate();
  const res = useMg<any>(sn ? 'sn/detail' : null, { sn });
  const d = sn && res.data?.sn === sn ? res.data : null;
  const [edit, setEdit] = useState<{ batch: string; note: string } | null>(null);
  const cur = edit || { batch: d?.batch || '', note: d?.note || '' };
  const close = () => {
    setEdit(null);
    onClose();
  };
  return (
    <Dialog open={!!sn} onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-mono">{sn}</DialogTitle>
          <DialogDescription>{t('MG.sn.detailHint')}</DialogDescription>
        </DialogHeader>
        <MgError error={res.error} />
        {d && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap gap-2 items-center">
              <StateBadge ns="saleState" value={d.sale_state} />
              {d.registered ? (
                <OnlineDot online={d.online} />
              ) : (
                <span className="text-muted-foreground">{t('MG.sn.notProvisioned')}</span>
              )}
              {d.firmware && (
                <span className="text-muted-foreground">
                  {t('MG.sn.firmware')} {d.firmware}
                </span>
              )}
            </div>
            <DecodedView d={d.decoded} />
            <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-1.5">
              <dt className="text-muted-foreground">{t('MG.sn.ocppPassword')}</dt>
              <dd>{d.has_ocpp_password ? t('MG.sn.isSet') : t('MG.sn.notSet')}</dd>
              <dt className="text-muted-foreground">{t('MG.sn.offlineCred')}</dt>
              <dd>
                {!d.offline.supported
                  ? t('MG.sn.offlineUnsupported')
                  : d.offline.has_devkey
                    ? t('MG.sn.offlineReady', {
                        ver: d.offline.auth_ver,
                        on: d.offline.offline_ok ? t('MG.common.yes') : t('MG.common.no'),
                      })
                    : t('MG.sn.offlineNoKey')}
              </dd>
              <dt className="text-muted-foreground">{t('MG.sn.soldAt')}</dt>
              <dd>{fmtTime(d.sold_at)}</dd>
              <dt className="text-muted-foreground">{t('MG.sn.lastSeen')}</dt>
              <dd>{fmtTime(d.last_seen)}</dd>
              <dt className="text-muted-foreground">{t('MG.sn.members')}</dt>
              <dd>
                {d.binds.length
                  ? d.binds.map((b: any) => `${b.email} (${t(`MG.role.${b.role}`)})`).join(', ')
                  : t('MG.sn.noBinds')}
              </dd>
            </dl>
            <div className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-2 items-center">
              <span className="text-muted-foreground">{t('MG.sn.batch')}</span>
              <Input
                value={cur.batch}
                maxLength={64}
                onChange={(e) => setEdit({ ...cur, batch: e.target.value })}
              />
              <span className="text-muted-foreground">{t('MG.sn.note')}</span>
              <Input
                value={cur.note}
                maxLength={200}
                onChange={(e) => setEdit({ ...cur, note: e.target.value })}
              />
            </div>
            {d.log.length > 0 && (
              <div>
                <div className="font-medium mb-1">{t('MG.sn.recentLog')}</div>
                <ul className="text-xs text-muted-foreground space-y-0.5 max-h-40 overflow-y-auto">
                  {d.log.map((l: any) => (
                    <li key={l.id}>
                      {fmtTime(l.at)} · {l.actor || '—'} · {l.action}
                      {!l.ok && ` · ${t('MG.common.failed')}`}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            {t('MG.common.close')}
          </Button>
          <Button
            disabled={!edit || !sn}
            onClick={async () => {
              if (sn && edit) await onSave({ sn, ...edit });
              close();
            }}
          >
            {t('MG.common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
