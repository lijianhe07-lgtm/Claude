'use client';

import React, { useEffect, useState } from 'react';
import { useTranslate } from '@refinedev/core';
import { Plus, Rocket } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@lib/client/components/ui/button';
import { Badge } from '@lib/client/components/ui/badge';
import { Checkbox } from '@lib/client/components/ui/checkbox';
import { Input } from '@lib/client/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@lib/client/components/ui/tabs';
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
import { fmtTime, mgCall, useMg } from '@lib/client/mg/api';
import {
  ConfirmAction,
  type MgColumn,
  MgError,
  MgPage,
  MgPager,
  MgTable,
  OnlineDot,
  ReloadButton,
  StateBadge,
  useMgAction,
  useMgErrorText,
} from '@lib/client/mg/ui';

const LIMIT = 20;
const TARGET_STATES = [
  'pending',
  'sent',
  'downloading',
  'installing',
  'installed',
  'failed',
  'skipped',
];

interface Fw {
  id: string;
  name: string;
  version: string;
  url: string;
  fw_type: string;
  model_codes: string[];
  sha256: string;
  note: string;
  enabled: boolean;
  created: string;
  created_by: string | null;
  jobs: number;
}
interface Job {
  id: string;
  fw_id: string;
  name: string;
  state: string;
  batch_size: number;
  max_failures: number;
  created: string;
  created_by: string | null;
  note: string;
  fw_name: string;
  fw_version: string;
  counts: Record<string, number>;
}

function Progress({ counts }: { counts: Record<string, number> }) {
  const t = useTranslate();
  const total = Object.values(counts || {}).reduce((s, n) => s + n, 0) || 1;
  const done = counts?.installed || 0;
  const failed = counts?.failed || 0;
  const active = (counts?.sent || 0) + (counts?.downloading || 0) + (counts?.installing || 0);
  return (
    <div className="min-w-[180px]">
      <div className="flex h-2 rounded-full overflow-hidden bg-muted">
        <div className="bg-success" style={{ width: `${(done / total) * 100}%` }} />
        <div className="bg-primary/60" style={{ width: `${(active / total) * 100}%` }} />
        <div className="bg-destructive" style={{ width: `${(failed / total) * 100}%` }} />
      </div>
      <div className="text-xs text-muted-foreground mt-1">
        {t('MG.ota.progress', {
          done,
          total: Object.values(counts || {}).reduce((s, n) => s + n, 0),
          active,
          failed,
        })}
      </div>
    </div>
  );
}

export const Firmware = () => {
  const t = useTranslate();
  const act = useMgAction();
  const [tab, setTab] = useState('jobs');
  const [page, setPage] = useState(1);
  const [addOpen, setAddOpen] = useState(false);
  const [jobFw, setJobFw] = useState<Fw | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [delFw, setDelFw] = useState<Fw | null>(null);

  const fws = useMg<{ rows: Fw[] }>('fw/list');
  const jobs = useMg<{ total: number; rows: Job[] }>('ota/list', { page, limit: LIMIT });
  const reload = () => {
    fws.reload();
    jobs.reload();
  };
  // Running jobs move on their own: refresh the list every 15 s while this tab is open.
  const jobsReload = jobs.reload;
  const anyActive = !!jobs.data?.rows.some((j) => j.state === 'running');
  useEffect(() => {
    if (!anyActive || tab !== 'jobs') return;
    const id = setInterval(jobsReload, 15000);
    return () => clearInterval(id);
  }, [anyActive, tab, jobsReload]);

  const fwCols: MgColumn<Fw>[] = [
    {
      key: 'name',
      title: t('MG.fw.name'),
      render: (f) => (
        <div>
          <div className="font-medium">
            {f.name} <span className="font-mono">{f.version}</span>
          </div>
          <div className="text-xs text-muted-foreground break-all max-w-md whitespace-normal">
            {f.url}
          </div>
        </div>
      ),
    },
    { key: 'type', title: t('MG.sn.fwType'), render: (f) => t(`MG.fwType.${f.fw_type}`) },
    {
      key: 'models',
      title: t('MG.fw.models'),
      render: (f) => (f.model_codes.length ? f.model_codes.join(', ') : t('MG.fw.allModels')),
    },
    {
      key: 'enabled',
      title: t('MG.common.status'),
      render: (f) =>
        f.enabled ? (
          <Badge variant="success">{t('MG.fw.enabled')}</Badge>
        ) : (
          <Badge variant="muted">{t('MG.fw.disabled')}</Badge>
        ),
    },
    {
      key: 'created',
      title: t('MG.fw.added'),
      render: (f) => (
        <div>
          <div>{fmtTime(f.created)}</div>
          <div className="text-xs text-muted-foreground">{f.created_by || ''}</div>
        </div>
      ),
    },
    {
      key: 'act',
      title: '',
      className: 'text-right whitespace-nowrap',
      render: (f) => (
        <span className="inline-flex gap-2">
          {f.enabled && (
            <Button size="sm" onClick={() => setJobFw(f)}>
              <Rocket /> {t('MG.ota.create')}
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              if (await act('fw/set_enabled', { id: f.id, enabled: !f.enabled })) fws.reload();
            }}
          >
            {f.enabled ? t('MG.fw.disable') : t('MG.fw.enable')}
          </Button>
          {f.jobs === 0 && (
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive"
              onClick={() => setDelFw(f)}
            >
              {t('MG.common.delete')}
            </Button>
          )}
        </span>
      ),
    },
  ];

  const jobCols: MgColumn<Job>[] = [
    {
      key: 'name',
      title: t('MG.ota.job'),
      render: (j) => (
        <div>
          <div className="font-medium">{j.name}</div>
          <div className="text-xs text-muted-foreground">
            {j.fw_name} {j.fw_version}
          </div>
        </div>
      ),
    },
    {
      key: 'state',
      title: t('MG.common.status'),
      render: (j) => (
        <div>
          <StateBadge ns="otaState" value={j.state} />
          {j.note && <div className="text-xs text-destructive mt-1">{j.note}</div>}
        </div>
      ),
    },
    {
      key: 'progress',
      title: t('MG.ota.progressTitle'),
      render: (j) => <Progress counts={j.counts} />,
    },
    {
      key: 'created',
      title: t('MG.ota.created'),
      render: (j) => (
        <div>
          <div>{fmtTime(j.created)}</div>
          <div className="text-xs text-muted-foreground">{j.created_by || ''}</div>
        </div>
      ),
    },
  ];

  return (
    <MgPage
      title={t('MG.fw.title')}
      description={t('MG.fw.description')}
      actions={
        <>
          <Button size="sm" onClick={() => setAddOpen(true)}>
            <Plus /> {t('MG.fw.add')}
          </Button>
          <ReloadButton onClick={reload} loading={fws.loading || jobs.loading} />
        </>
      }
    >
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="jobs">{t('MG.ota.tabJobs')}</TabsTrigger>
          <TabsTrigger value="files">{t('MG.fw.tabFiles')}</TabsTrigger>
        </TabsList>
        <TabsContent value="jobs" className="flex flex-col gap-4 mt-3">
          <MgError error={jobs.error} />
          <MgTable
            columns={jobCols}
            rows={jobs.data?.rows}
            rowKey={(j) => j.id}
            loading={jobs.loading}
            empty={t('MG.ota.empty')}
            onRowClick={(j) => setJobId(j.id)}
          />
          <MgPager page={page} limit={LIMIT} total={jobs.data?.total || 0} onPage={setPage} />
        </TabsContent>
        <TabsContent value="files" className="flex flex-col gap-4 mt-3">
          <MgError error={fws.error} />
          <MgTable
            columns={fwCols}
            rows={fws.data?.rows}
            rowKey={(f) => f.id}
            loading={fws.loading}
            empty={t('MG.fw.empty')}
          />
        </TabsContent>
      </Tabs>

      <AddFirmwareDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        onDone={() => {
          fws.reload();
          setTab('files');
        }}
      />
      <CreateJobDialog
        fw={jobFw}
        onClose={() => setJobFw(null)}
        onDone={() => {
          reload();
          setTab('jobs');
        }}
      />
      <JobDialog id={jobId} onClose={() => setJobId(null)} onChanged={jobs.reload} />
      <ConfirmAction
        open={!!delFw}
        onOpenChange={(o) => !o && setDelFw(null)}
        destructive
        title={t('MG.fw.confirmDelete', { name: `${delFw?.name || ''} ${delFw?.version || ''}` })}
        run={async () => {
          await mgCall('fw/delete', { id: delFw!.id });
          fws.reload();
        }}
      />
    </MgPage>
  );
};

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="font-medium">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

function AddFirmwareDialog({
  open,
  onOpenChange,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onDone: () => void;
}) {
  const t = useTranslate();
  const act = useMgAction();
  const empty = {
    name: '',
    version: '',
    url: '',
    fw_type: 'ocpp_mg',
    model_codes: '',
    sha256: '',
    note: '',
  };
  const [f, setF] = useState(empty);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF({ ...f, [k]: e.target.value });
  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('MG.fw.add')}</DialogTitle>
          <DialogDescription>{t('MG.fw.addHint')}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('MG.fw.name')}>
              <Input value={f.name} onChange={set('name')} placeholder="MG-L01" maxLength={100} />
            </Field>
            <Field label={t('MG.fw.version')} hint={t('MG.fw.versionHint')}>
              <Input
                value={f.version}
                onChange={set('version')}
                placeholder="1.2.0"
                maxLength={50}
              />
            </Field>
          </div>
          <Field label={t('MG.fw.url')} hint={t('MG.fw.urlHint')}>
            <Input value={f.url} onChange={set('url')} placeholder="http://…/mg-l01-1.2.0.ota" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('MG.sn.fwType')}>
              <Select value={f.fw_type} onValueChange={(v) => setF({ ...f, fw_type: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ocpp_mg">{t('MG.fwType.ocpp_mg')}</SelectItem>
                  <SelectItem value="ocpp_std">{t('MG.fwType.ocpp_std')}</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label={t('MG.fw.models')} hint={t('MG.fw.modelsHint')}>
              <Input value={f.model_codes} onChange={set('model_codes')} placeholder="11, 12" />
            </Field>
          </div>
          <Field label="SHA-256" hint={t('MG.common.optional')}>
            <Input value={f.sha256} onChange={set('sha256')} className="font-mono" maxLength={64} />
          </Field>
          <Field label={t('MG.sn.note')} hint={t('MG.common.optional')}>
            <Input value={f.note} onChange={set('note')} maxLength={500} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            {t('MG.common.cancel')}
          </Button>
          <Button
            disabled={busy || !f.name.trim() || !f.version.trim() || !f.url.trim()}
            onClick={async () => {
              setBusy(true);
              const r = await act('fw/add', f);
              setBusy(false);
              if (r) {
                setF(empty);
                onOpenChange(false);
                onDone();
              }
            }}
          >
            {t('MG.common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CreateJobDialog({
  fw,
  onClose,
  onDone,
}: {
  fw: Fw | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const t = useTranslate();
  const errText = useMgErrorText();
  const [batch, setBatch] = useState('');
  const [fromVersion, setFromVersion] = useState('');
  const [snText, setSnText] = useState('');
  const [samples, setSamples] = useState<'exclude' | 'include' | 'only'>('exclude');
  const [limit, setLimit] = useState('');
  const [batchSize, setBatchSize] = useState('5');
  const [maxFailures, setMaxFailures] = useState('3');
  const [busy, setBusy] = useState(false);
  const sns = snText.split(/[\s,;]+/).filter(Boolean);
  const filter = {
    batch: batch.trim() || undefined,
    from_version: fromVersion.trim() || undefined,
    sns: sns.length ? sns : undefined,
    include_samples: samples !== 'exclude' || undefined,
    only_samples: samples === 'only' || undefined,
  };
  const preview = useMg<{
    count: number;
    online: number;
    versions: { version: string; n: number }[];
  }>(fw ? 'ota/preview' : null, { fw_id: fw?.id, filter });
  const n = preview.data?.count || 0;
  const willSend = limit ? Math.min(n, Math.max(1, +limit || 0)) : n;

  const create = async () => {
    setBusy(true);
    try {
      const r = await mgCall('ota/create', {
        fw_id: fw!.id,
        filter,
        limit: limit ? +limit : undefined,
        batch_size: +batchSize || 5,
        max_failures: +maxFailures || 3,
      });
      toast.success(t('MG.ota.createdN', { n: r.targets }));
      onClose();
      onDone();
    } catch (e: any) {
      toast.error(errText(String(e?.message || e)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!fw} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {t('MG.ota.create')} · {fw?.name} {fw?.version}
          </DialogTitle>
          <DialogDescription>{t('MG.ota.createHint')}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="text-sm font-medium">{t('MG.ota.scope')}</div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('MG.sn.batch')} hint={t('MG.common.optional')}>
              <Input value={batch} onChange={(e) => setBatch(e.target.value)} />
            </Field>
            <Field label={t('MG.ota.fromVersion')} hint={t('MG.common.optional')}>
              <Input value={fromVersion} onChange={(e) => setFromVersion(e.target.value)} />
            </Field>
          </div>
          <Field label={t('MG.ota.snList')} hint={t('MG.ota.snListHint')}>
            <Input
              value={snText}
              onChange={(e) => setSnText(e.target.value)}
              className="font-mono"
            />
          </Field>
          <Field label={t('MG.ota.samples')}>
            <Select value={samples} onValueChange={(v) => setSamples(v as typeof samples)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="exclude">{t('MG.ota.samplesExclude')}</SelectItem>
                <SelectItem value="include">{t('MG.ota.samplesInclude')}</SelectItem>
                <SelectItem value="only">{t('MG.ota.samplesOnly')}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <div className="text-sm font-medium mt-1">{t('MG.ota.pace')}</div>
          <div className="grid grid-cols-3 gap-3">
            <Field label={t('MG.ota.limit')} hint={t('MG.ota.limitHint')}>
              <Input
                value={limit}
                onChange={(e) => setLimit(e.target.value.replace(/\D/g, ''))}
                inputMode="numeric"
              />
            </Field>
            <Field label={t('MG.ota.batchSize')} hint={t('MG.ota.batchSizeHint')}>
              <Input
                value={batchSize}
                onChange={(e) => setBatchSize(e.target.value.replace(/\D/g, ''))}
                inputMode="numeric"
              />
            </Field>
            <Field label={t('MG.ota.maxFailures')} hint={t('MG.ota.maxFailuresHint')}>
              <Input
                value={maxFailures}
                onChange={(e) => setMaxFailures(e.target.value.replace(/\D/g, ''))}
                inputMode="numeric"
              />
            </Field>
          </div>
          <div className="rounded-md border border-border p-3 text-sm">
            <MgError error={preview.error} />
            {preview.data && (
              <>
                <div>
                  {t('MG.ota.previewResult', { n, online: preview.data.online, send: willSend })}
                </div>
                {preview.data.versions.length > 0 && (
                  <div className="text-xs text-muted-foreground mt-1">
                    {t('MG.ota.currentVersions')}{' '}
                    {preview.data.versions.map((v) => `${v.version} × ${v.n}`).join(', ')}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            {t('MG.common.cancel')}
          </Button>
          <Button disabled={busy || !n} onClick={create}>
            {t('MG.ota.start', { n: willSend })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function JobDialog({
  id,
  onClose,
  onChanged,
}: {
  id: string | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const t = useTranslate();
  const act = useMgAction();
  const res = useMg<any>(id ? 'ota/detail' : null, { id });
  const j = id && res.data?.id === id ? res.data : null;
  const [filter, setFilter] = useState('all');
  const [onlyOffline, setOnlyOffline] = useState(false);
  const reload = res.reload;
  const live = !!j && ['running', 'paused'].includes(j.state);
  useEffect(() => {
    if (!live) return;
    const tm = setInterval(reload, 10000);
    return () => clearInterval(tm);
  }, [live, reload]);

  const run = async (name: string, body: Record<string, unknown>) => {
    if (await act(name, { id, ...body })) {
      reload();
      onChanged();
    }
  };
  const targets: any[] = (j?.targets || []).filter(
    (x: any) => (filter === 'all' || x.state === filter) && (!onlyOffline || !x.online),
  );
  const cols: MgColumn<any>[] = [
    { key: 'sn', title: 'SN', render: (x) => <span className="font-mono">{x.sn}</span> },
    {
      key: 'online',
      title: t('MG.common.status'),
      render: (x) => <OnlineDot online={!!x.online} />,
    },
    {
      key: 'state',
      title: t('MG.ota.targetState'),
      render: (x) => <StateBadge ns="targetState" value={x.state} />,
    },
    {
      key: 'ver',
      title: t('MG.sn.firmware'),
      render: (x) => `${x.from_version || '?'} → ${x.fw || '?'}`,
    },
    {
      key: 'detail',
      title: t('MG.log.detail'),
      className: 'whitespace-normal text-xs',
      render: (x) => x.detail || '—',
    },
    { key: 'updated', title: t('MG.ota.updated'), render: (x) => fmtTime(x.updated) },
    {
      key: 'act',
      title: '',
      render: (x) =>
        x.state === 'failed' && (
          <Button
            size="xs"
            variant="ghost"
            className="px-2"
            onClick={() => run('ota/retry', { sn: x.sn })}
          >
            {t('MG.ota.retry')}
          </Button>
        ),
    },
  ];
  return (
    <Dialog open={!!id} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{j?.name || t('MG.ota.job')}</DialogTitle>
          <DialogDescription>
            {j ? `${j.fw_name} ${j.fw_version} · ${j.fw_url}` : ''}
          </DialogDescription>
        </DialogHeader>
        <MgError error={res.error} />
        {j && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <StateBadge ns="otaState" value={j.state} />
              <Progress counts={j.counts} />
              <span className="text-xs text-muted-foreground">
                {t('MG.ota.paceSummary', { batch: j.batch_size, max: j.max_failures })}
              </span>
              <span className="ml-auto inline-flex gap-2">
                {j.state === 'running' && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => run('ota/set_state', { action: 'pause' })}
                  >
                    {t('MG.ota.pause')}
                  </Button>
                )}
                {j.state === 'paused' && (
                  <Button size="sm" onClick={() => run('ota/set_state', { action: 'resume' })}>
                    {t('MG.ota.resume')}
                  </Button>
                )}
                {(j.counts?.failed || 0) > 0 && (
                  <Button size="sm" variant="outline" onClick={() => run('ota/retry', {})}>
                    {t('MG.ota.retryFailed')}
                  </Button>
                )}
                {['running', 'paused'].includes(j.state) && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-destructive"
                    onClick={() => run('ota/set_state', { action: 'cancel' })}
                  >
                    {t('MG.ota.cancel')}
                  </Button>
                )}
              </span>
            </div>
            {j.note && <div className="text-sm text-destructive">{j.note}</div>}
            <div className="flex flex-wrap items-center gap-3">
              <Select value={filter} onValueChange={setFilter}>
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('MG.common.all')}</SelectItem>
                  {TARGET_STATES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {t(`MG.targetState.${s}`)} ({j.counts?.[s] || 0})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <label className="inline-flex items-center gap-2 text-sm">
                <Checkbox checked={onlyOffline} onCheckedChange={(v) => setOnlyOffline(!!v)} />
                {t('MG.ota.onlyOffline')}
              </label>
            </div>
            <MgTable columns={cols} rows={targets} rowKey={(x) => x.sn} />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
