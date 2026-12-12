'use client';

import React, { useMemo, useState } from 'react';
import { useTranslate } from '@refinedev/core';
import { ArrowDown, ArrowUp, KeyRound, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@lib/client/components/ui/badge';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@lib/client/components/ui/tabs';
import { fmtTime, mgCall, useMg } from '@lib/client/mg/api';
import { AppTag } from '@lib/client/mg/app-switcher';
import { useMgSession } from '@lib/client/mg/session';
import {
  type MgColumn,
  MgError,
  MgPage,
  MgSearch,
  MgTable,
  ReloadButton,
  Stat,
  useMgAction,
  useMgErrorText,
} from '@lib/client/mg/ui';
import { BLANK_TPL, type LabelDoc, LabelEditor, type LabelTpl } from './label-editor';

// ---------- data shapes (mg-app-api factory.mjs) ----------
interface Fw {
  id: string;
  name: string;
  version: string;
  sha256: string;
  size: number;
  flash_addr: number;
  note: string;
  enabled: boolean;
  created: string | null;
  created_by: string;
}
interface Profile {
  id: string;
  name: string;
  sn_prefix: string;
  env: Record<string, string>;
  label: { template?: string; vars?: Record<string, string>; tpl_id?: string };
  options: Record<string, unknown>;
  batch: string;
  note: string;
  enabled: boolean;
  updated: string | null;
  updated_by: string;
  steps: string[];
  fw: { id: string; name: string; version: string; enabled: boolean } | null;
  decoded: { model: string; power: string; connector: string; comm: string; dlb: string };
}
interface Task {
  no: string;
  profile_id: string;
  profile: string;
  sn_prefix: string;
  model: string;
  qty: number;
  cards: number;
  sample: boolean;
  open: boolean;
  note: string;
  app: string;
  done: number;
  updated: string | null;
  updated_by: string;
}
interface Op {
  id: string;
  name: string;
  role: string;
  disabled: boolean;
  note: string;
  created_by: string;
  last_login: string | null;
}
interface Unit {
  id: string;
  sn: string;
  profile: string;
  task_no: string;
  cards: string[];
  op: string;
  station: string;
  model: string;
  state: string;
  attempts: number;
  detail: Record<string, any>;
  created: string | null;
  finished: string | null;
}
interface Tables {
  version: string;
  models: Record<string, string>;
  powers: Record<string, string>;
  std_ac: Record<string, string>;
  std_dc: Record<string, string>;
  forms: Record<string, string>;
  comms: Record<string, string>;
  dlbs: Record<string, string>;
  plugs: Record<string, string>;
  classes: Record<string, string>;
  // Values added in the admin UI (the built-in ones can't be changed) and the codes still unused, per field.
  custom: Record<string, Record<string, string>>;
  free: Record<string, string[]>;
}
interface Steps {
  actions: Record<string, string>;
  default: string[];
  required: string[];
}

const kvToText = (o?: Record<string, string>) =>
  Object.entries(o || {})
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
/** "key=value" per line → object; returns null when a line has no "=". */
const textToKv = (text: string): Record<string, string> | null => {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const i = line.indexOf('=');
    if (i < 1) return null;
    out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return out;
};
const fmtSize = (n: number) => (n >= 1024 ? `${(n / 1024).toFixed(1)} KB` : `${n} B`);
const hex = (n: number) => '0x' + n.toString(16).toUpperCase().padStart(8, '0');

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

export const Factory = () => {
  const t = useTranslate();
  const { me } = useMgSession();
  const [tab, setTab] = useState('tasks');
  // Firmware, templates and line accounts are shared by all apps: only accounts without a scope limit edit them.
  const canGlobal = !!me && !me.readonly && me.can_all_apps;
  const canWrite = !!me && !me.readonly;

  const fws = useMg<{ rows: Fw[] }>('factory/fw_list');
  const profiles = useMg<{ rows: Profile[] }>('factory/profiles');
  const tasks = useMg<{ rows: Task[] }>('factory/tasks');
  const reloadAll = () => {
    fws.reload();
    profiles.reload();
    tasks.reload();
  };

  return (
    <MgPage
      title={t('MG.factory.title')}
      description={t('MG.factory.description')}
      actions={<ReloadButton onClick={reloadAll} loading={tasks.loading} />}
    >
      <MgError error={tasks.error || profiles.error || fws.error} />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          {['tasks', 'profiles', 'labels', 'fw', 'units', 'ops'].map((k) => (
            <TabsTrigger key={k} value={k}>
              {t(`MG.factory.tab.${k}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="tasks" className="flex flex-col gap-4 mt-3">
          <TasksTab
            tasks={tasks.data?.rows}
            loading={tasks.loading}
            profiles={profiles.data?.rows || []}
            canWrite={canWrite}
            reload={tasks.reload}
          />
        </TabsContent>
        <TabsContent value="profiles" className="flex flex-col gap-4 mt-3">
          <ProfilesTab
            profiles={profiles.data?.rows}
            loading={profiles.loading}
            fws={fws.data?.rows || []}
            canWrite={canGlobal}
            reload={profiles.reload}
          />
        </TabsContent>
        <TabsContent value="labels" className="flex flex-col gap-4 mt-3">
          {tab === 'labels' && <LabelsTab canWrite={canGlobal} />}
        </TabsContent>
        <TabsContent value="fw" className="flex flex-col gap-4 mt-3">
          <FwTab
            fws={fws.data?.rows}
            loading={fws.loading}
            canWrite={canGlobal}
            reload={fws.reload}
          />
        </TabsContent>
        <TabsContent value="units" className="flex flex-col gap-4 mt-3">
          {tab === 'units' && <UnitsTab />}
        </TabsContent>
        <TabsContent value="ops" className="flex flex-col gap-4 mt-3">
          {tab === 'ops' && <OpsTab canWrite={canGlobal} />}
        </TabsContent>
      </Tabs>
    </MgPage>
  );
};

// ======================= tasks =======================
interface TaskForm {
  is_new: boolean;
  no: string;
  profile_id: string;
  model: string;
  qty: string;
  cards: string;
  sample: boolean;
  open: boolean;
  app: string;
  note: string;
  done: number;
}

function TasksTab({
  tasks,
  loading,
  profiles,
  canWrite,
  reload,
}: {
  tasks?: Task[];
  loading: boolean;
  profiles: Profile[];
  canWrite: boolean;
  reload: () => void;
}) {
  const t = useTranslate();
  const text = useMgErrorText();
  const { me, app: currentApp } = useMgSession();
  const apps = me?.apps || [];
  const [form, setForm] = useState<TaskForm | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<TaskForm>) => form && setForm({ ...form, ...p });

  const columns: MgColumn<Task>[] = [
    {
      key: 'no',
      title: t('MG.factory.task.no'),
      render: (r) => (
        <div>
          <div className="font-mono font-semibold">{r.no}</div>
          {r.note && <div className="text-xs text-muted-foreground">{r.note}</div>}
        </div>
      ),
    },
    {
      key: 'model',
      title: t('MG.factory.task.model'),
      render: (r) => (
        <span>
          {r.model} {r.sample && <Badge variant="secondary">{t('MG.saleState.sample')}</Badge>}
        </span>
      ),
    },
    {
      key: 'profile',
      title: t('MG.factory.task.profile'),
      render: (r) => (
        <div>
          <div>{r.profile || '—'}</div>
          <div className="font-mono text-xs text-muted-foreground">{r.sn_prefix}</div>
        </div>
      ),
    },
    ...(apps.length > 1
      ? [{ key: 'app', title: 'App', render: (r: Task) => <AppTag code={r.app} /> }]
      : []),
    {
      key: 'progress',
      title: t('MG.factory.task.progress'),
      render: (r) => (
        <div className="min-w-[120px]">
          <div className="text-sm">
            {r.done} / {r.qty}
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-muted">
            <div
              className="h-1.5 rounded-full bg-primary"
              style={{ width: `${Math.min(100, (r.done / Math.max(1, r.qty)) * 100)}%` }}
            />
          </div>
        </div>
      ),
    },
    {
      key: 'cards',
      title: t('MG.factory.task.cards'),
      render: (r) => (r.cards ? t('MG.factory.task.cardsN', { n: r.cards }) : '—'),
    },
    {
      key: 'open',
      title: t('MG.common.status'),
      render: (r) =>
        r.open ? (
          <Badge variant="success">{t('MG.factory.task.open')}</Badge>
        ) : (
          <Badge variant="muted">{t('MG.factory.task.closed')}</Badge>
        ),
    },
    {
      key: 'ops',
      title: '',
      render: (r) =>
        canWrite && (
          <Button
            size="sm"
            variant="ghost"
            title={t('MG.factory.edit')}
            onClick={() =>
              setForm({
                is_new: false,
                no: r.no,
                profile_id: r.profile_id,
                model: r.model,
                qty: String(r.qty),
                cards: String(r.cards),
                sample: r.sample,
                open: r.open,
                app: r.app,
                note: r.note,
                done: r.done,
              })
            }
          >
            <Pencil className="size-4" />
          </Button>
        ),
    },
  ];

  const valid =
    !!form &&
    /^[A-Z0-9][A-Z0-9._-]{2,39}$/.test(form.no) &&
    !!form.profile_id &&
    /^[\x20-\x7E]+$/.test(form.model.trim()) &&
    +form.qty >= Math.max(1, form.done) &&
    +form.cards >= 0 &&
    +form.cards <= 5;
  const save = async () => {
    if (!form) return;
    setBusy(true);
    try {
      await mgCall('factory/task_save', {
        ...form,
        model: form.model.trim(),
        qty: +form.qty,
        cards: +form.cards,
      });
      toast.success(t('MG.common.done'));
      setForm(null);
      reload();
    } catch (e: any) {
      toast.error(text(String(e?.message || e)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{t('MG.factory.task.hint')}</p>
        {canWrite && (
          <Button
            size="sm"
            disabled={!profiles.length}
            onClick={() =>
              setForm({
                is_new: true,
                no: '',
                profile_id: profiles.find((p) => p.enabled)?.id || '',
                model: '',
                qty: '100',
                cards: '2',
                sample: false,
                open: true,
                app: currentApp?.code || apps[0]?.code || 'chargemax',
                note: '',
                done: 0,
              })
            }
          >
            <Plus /> {t('MG.factory.task.create')}
          </Button>
        )}
      </div>
      <MgTable
        columns={columns}
        rows={tasks}
        rowKey={(r) => r.no}
        loading={loading}
        empty={t('MG.factory.task.empty')}
      />
      {form && (
        <Dialog open onOpenChange={(o) => !o && !busy && setForm(null)}>
          <DialogContent className="sm:max-w-xl">
            <DialogHeader>
              <DialogTitle>
                {form.is_new ? t('MG.factory.task.create') : t('MG.factory.task.editTitle')}
              </DialogTitle>
              <DialogDescription>{t('MG.factory.task.formHint')}</DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('MG.factory.task.no')}>
                <Input
                  value={form.no}
                  disabled={!form.is_new}
                  className="font-mono"
                  maxLength={40}
                  placeholder="MO20261212-01"
                  onChange={(e) => set({ no: e.target.value.toUpperCase() })}
                />
              </Field>
              <Field label={t('MG.factory.task.model')}>
                <Input
                  value={form.model}
                  maxLength={64}
                  placeholder="Q3-22-T2S"
                  onChange={(e) => set({ model: e.target.value })}
                />
              </Field>
              <div className="col-span-2">
                <Field label={t('MG.factory.task.profile')}>
                  <Select
                    value={form.profile_id}
                    onValueChange={(v) => set({ profile_id: v })}
                    disabled={form.done > 0}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {profiles.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}（{p.sn_prefix}）{p.enabled ? '' : ` · ${t('MG.factory.off')}`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              <Field label={t('MG.factory.task.qty')}>
                <Input
                  type="number"
                  min={Math.max(1, form.done)}
                  value={form.qty}
                  onChange={(e) => set({ qty: e.target.value })}
                />
              </Field>
              <Field label={t('MG.factory.task.cardsPer')}>
                <Input
                  type="number"
                  min={0}
                  max={5}
                  value={form.cards}
                  onChange={(e) => set({ cards: e.target.value })}
                />
              </Field>
              {apps.length > 1 && (
                <Field label="App">
                  <Select
                    value={form.app}
                    onValueChange={(v) => set({ app: v })}
                    disabled={form.done > 0}
                  >
                    <SelectTrigger className="w-full">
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
                </Field>
              )}
              <Field label={t('MG.account.note')}>
                <Input
                  value={form.note}
                  maxLength={200}
                  placeholder={t('MG.common.optional')}
                  onChange={(e) => set({ note: e.target.value })}
                />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={form.sample} onCheckedChange={(v) => set({ sample: !!v })} />
                {t('MG.factory.task.sample')}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={form.open} onCheckedChange={(v) => set({ open: !!v })} />
                {t('MG.factory.task.openHint')}
              </label>
            </div>
            <DialogFooter>
              <Button variant="outline" disabled={busy} onClick={() => setForm(null)}>
                {t('MG.common.cancel')}
              </Button>
              <Button disabled={busy || !valid} onClick={save}>
                {t('MG.common.save')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

// ======================= templates (profiles) =======================
interface ProfileForm {
  id?: string;
  name: string;
  prefix: string[]; // model(2) power(2) std(1) form(1) comm(1) opt(1)
  fw_id: string;
  env: string;
  labelVars: string;
  labelId: string;
  steps: string[];
  enabled: boolean;
  old?: Profile;
}
const splitPrefix = (p: string) => [p.slice(0, 2), p.slice(2, 4), p[4], p[5], p[6], p[7]];
const DEFAULT_ENV =
  'sn={sn}\nserver:url0=wss://ocpp.maxgreen-ev.com\nAuthorizationKey={ocpp_password}';

function ProfilesTab({
  profiles,
  loading,
  fws,
  canWrite,
  reload,
}: {
  profiles?: Profile[];
  loading: boolean;
  fws: Fw[];
  canWrite: boolean;
  reload: () => void;
}) {
  const t = useTranslate();
  const steps = useMg<Steps>('factory/steps');
  const [form, setForm] = useState<ProfileForm | null>(null);

  const columns: MgColumn<Profile>[] = [
    {
      key: 'name',
      title: t('MG.factory.profile.name'),
      render: (r) => <span className="font-medium">{r.name}</span>,
    },
    {
      key: 'prefix',
      title: t('MG.factory.profile.prefix'),
      render: (r) => (
        <div>
          <div className="font-mono">{r.sn_prefix}</div>
          <div className="text-xs text-muted-foreground">
            {[r.decoded.model, r.decoded.power, r.decoded.connector].join(' · ')}
          </div>
        </div>
      ),
    },
    {
      key: 'fw',
      title: t('MG.factory.profile.fw'),
      render: (r) =>
        r.fw ? (
          <span>
            {r.fw.name} {r.fw.version}
            {!r.fw.enabled && (
              <Badge variant="destructive" className="ml-1.5">
                {t('MG.factory.off')}
              </Badge>
            )}
          </span>
        ) : (
          '—'
        ),
    },
    {
      key: 'steps',
      title: t('MG.factory.profile.steps'),
      render: (r) => t('MG.factory.profile.stepsN', { n: r.steps.length }),
    },
    {
      key: 'state',
      title: t('MG.common.status'),
      render: (r) =>
        r.enabled ? (
          <Badge variant="success">{t('MG.factory.on')}</Badge>
        ) : (
          <Badge variant="muted">{t('MG.factory.off')}</Badge>
        ),
    },
    { key: 'upd', title: t('MG.factory.updated'), render: (r) => fmtTime(r.updated) },
    {
      key: 'ops',
      title: '',
      render: (r) =>
        canWrite && (
          <Button
            size="sm"
            variant="ghost"
            title={t('MG.factory.edit')}
            onClick={() =>
              setForm({
                id: r.id,
                name: r.name,
                prefix: splitPrefix(r.sn_prefix),
                fw_id: r.fw?.id || '',
                env: kvToText(r.env),
                labelVars: kvToText(r.label?.vars),
                labelId: r.label?.tpl_id ? String(r.label.tpl_id) : '',
                steps: r.steps,
                enabled: r.enabled,
                old: r,
              })
            }
          >
            <Pencil className="size-4" />
          </Button>
        ),
    },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{t('MG.factory.profile.hint')}</p>
        {canWrite && (
          <Button
            size="sm"
            disabled={!steps.data}
            onClick={() =>
              setForm({
                name: '',
                prefix: splitPrefix('16041260'),
                fw_id: fws.find((f) => f.enabled)?.id || '',
                env: DEFAULT_ENV,
                labelVars: '',
                labelId: '',
                steps: steps.data?.default || [],
                enabled: true,
              })
            }
          >
            <Plus /> {t('MG.factory.profile.create')}
          </Button>
        )}
      </div>
      <MgTable
        columns={columns}
        rows={profiles}
        rowKey={(r) => r.id}
        loading={loading}
        empty={t('MG.factory.profile.empty')}
      />
      {form && steps.data && (
        <ProfileDialog
          form={form}
          setForm={setForm}
          fws={fws}
          catalog={steps.data}
          onDone={() => {
            setForm(null);
            reload();
          }}
        />
      )}
    </>
  );
}

function ProfileDialog({
  form,
  setForm,
  fws,
  catalog,
  onDone,
}: {
  form: ProfileForm;
  setForm: (f: ProfileForm | null) => void;
  fws: Fw[];
  catalog: Steps;
  onDone: () => void;
}) {
  const t = useTranslate();
  const text = useMgErrorText();
  const tables = useMg<Tables>('factory/tables');
  const labels = useMg<{ rows: LabelRow[] }>('factory/labels');
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<ProfileForm>) => setForm({ ...form, ...p });
  const tb = tables.data;
  const cls = form.prefix[0]?.[0];
  // The SN prefix is never typed: it is put together from the SN definition table (kept in mg-app-api's sn.mjs).
  const dc = cls === '3' || cls === '4';
  // [select key, options, field name in the SN table ('' = fixed list, no new values)]
  const parts: [string, Record<string, string>, string][] = tb
    ? [
        ['model', tb.models, 'models'],
        ['power', tb.powers, 'powers'],
        ['std', dc ? tb.std_dc : tb.std_ac, dc ? 'std_dc' : 'std_ac'],
        ['form', tb.forms, 'forms'],
        ['comm', tb.comms, ''],
        ['opt', cls === '2' ? tb.plugs : tb.dlbs, cls === '2' ? 'plugs' : 'dlbs'],
      ]
    : [];
  const [adding, setAdding] = useState<{ field: string; key: string; i: number } | null>(null);
  const prefix = form.prefix.join('');
  const env = useMemo(() => textToKv(form.env), [form.env]);
  const labelVars = useMemo(() => textToKv(form.labelVars), [form.labelVars]);
  const missing = catalog.required.filter((k) => !form.steps.includes(k));
  const valid =
    form.name.trim() && /^\d{8}$/.test(prefix) && env && labelVars && !missing.length && !busy;

  const move = (i: number, d: number) => {
    const s = form.steps.slice();
    [s[i], s[i + d]] = [s[i + d], s[i]];
    set({ steps: s });
  };
  const toggleStep = (k: string, on: boolean) => {
    if (!on) return set({ steps: form.steps.filter((x) => x !== k) });
    // A re-added step goes in front of the first step that follows it in the standard order.
    const at = form.steps.findIndex((x) => catalog.default.indexOf(x) > catalog.default.indexOf(k));
    const steps = form.steps.slice();
    steps.splice(at < 0 ? steps.length : at, 0, k);
    set({ steps });
  };

  const save = async () => {
    setBusy(true);
    try {
      await mgCall('factory/profile_save', {
        id: form.id,
        name: form.name.trim(),
        model: '',
        sn_prefix: prefix,
        fw_id: form.fw_id || null,
        env,
        label: {
          template: form.old?.label?.template || 'q3_v1',
          vars: labelVars,
          tpl_id: form.labelId || undefined,
        },
        batch: form.old?.batch || '',
        note: form.old?.note || '',
        enabled: form.enabled,
        // Production rule: no backup of the old firmware, full chip erase, wipe the external flash, print the nameplate.
        options: form.old?.options || {
          chip_erase: true,
          backup: false,
          nor_wipe: 'full',
          env_method: 'nor_env',
          print_label: true,
        },
        steps: form.steps,
      });
      toast.success(t('MG.common.done'));
      onDone();
    } catch (e: any) {
      toast.error(text(String(e?.message || e)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && setForm(null)}>
      <DialogContent className="sm:max-w-4xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {form.id ? t('MG.factory.profile.editTitle') : t('MG.factory.profile.create')}
          </DialogTitle>
          <DialogDescription>{t('MG.factory.profile.formHint')}</DialogDescription>
        </DialogHeader>
        <MgError error={tables.error} />
        <div className="grid gap-5 md:grid-cols-[1fr_300px]">
          <div className="flex flex-col gap-3">
            <Field label={t('MG.factory.profile.name')}>
              <Input
                value={form.name}
                maxLength={80}
                onChange={(e) => set({ name: e.target.value })}
              />
            </Field>
            <div>
              <div className="mb-1 flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{t('MG.factory.profile.prefix')}</span>
                <span className="font-mono font-semibold">{prefix}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {parts.map(([key, options, field], i) => (
                  <div key={key} className="flex gap-1">
                    <Select
                      value={form.prefix[i]}
                      onValueChange={(v) => {
                        const p = form.prefix.slice();
                        p[i] = v;
                        set({ prefix: p });
                      }}
                    >
                      <SelectTrigger
                        className="min-w-0 flex-1"
                        aria-label={t(`MG.factory.sn.${key}`)}
                      >
                        <SelectValue placeholder={t(`MG.factory.sn.${key}`)} />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(options)
                          .sort(([a], [b]) => a.localeCompare(b))
                          .map(([code, name]) => (
                            <SelectItem key={code} value={code}>
                              <span className="font-mono">{code}</span> {name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      disabled={!field}
                      title={
                        field
                          ? t('MG.factory.code.add', { f: t(`MG.factory.sn.${key}`) })
                          : t('MG.factory.code.fixed')
                      }
                      aria-label={t('MG.factory.code.add', { f: t(`MG.factory.sn.${key}`) })}
                      onClick={() => setAdding({ field, key, i })}
                    >
                      <Plus className="size-4" />
                    </Button>
                  </div>
                ))}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {t('MG.factory.profile.prefixHint', { v: tb?.version || '' })}
              </p>
            </div>
            <Field label={t('MG.factory.profile.fw')}>
              <Select value={form.fw_id} onValueChange={(v) => set({ fw_id: v })}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="—" />
                </SelectTrigger>
                <SelectContent>
                  {fws.map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {f.name} {f.version}
                      {f.enabled ? '' : ` · ${t('MG.factory.off')}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t('MG.factory.profile.env')}>
              <Textarea
                value={form.env}
                spellCheck={false}
                className="h-28 font-mono text-xs"
                aria-invalid={!env}
                onChange={(e) => set({ env: e.target.value })}
              />
            </Field>
            <p className="-mt-2 text-xs text-muted-foreground">{t('MG.factory.profile.envHint')}</p>
            <Field label={t('MG.label.forProfile')}>
              <Select
                value={form.labelId || 'none'}
                onValueChange={(v) => set({ labelId: v === 'none' ? '' : v })}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t('MG.label.none')}</SelectItem>
                  {(labels.data?.rows || []).map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.name}（{l.width_mm} × {l.height_mm} mm）
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t('MG.factory.profile.labelVars')}>
              <Textarea
                value={form.labelVars}
                spellCheck={false}
                className="h-20 font-mono text-xs"
                aria-invalid={!labelVars}
                onChange={(e) => set({ labelVars: e.target.value })}
              />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={form.enabled} onCheckedChange={(v) => set({ enabled: !!v })} />
              {t('MG.factory.profile.enabledHint')}
            </label>
          </div>
          <div>
            <div className="mb-1 text-sm text-muted-foreground">
              {t('MG.factory.profile.steps')}
            </div>
            <ol className="rounded-md border border-border text-sm">
              {form.steps.map((k, i) => (
                <li
                  key={k}
                  className="flex items-center gap-2 border-b border-border px-2 py-1 last:border-b-0"
                >
                  <span className="w-5 text-right text-xs text-muted-foreground">{i + 1}</span>
                  <span className="flex-1">{catalog.actions[k] || k}</span>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-6"
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                    aria-label={t('MG.factory.profile.moveUp')}
                  >
                    <ArrowUp className="size-3.5" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-6"
                    disabled={i === form.steps.length - 1}
                    onClick={() => move(i, 1)}
                    aria-label={t('MG.factory.profile.moveDown')}
                  >
                    <ArrowDown className="size-3.5" />
                  </Button>
                  <Checkbox
                    checked
                    disabled={catalog.required.includes(k)}
                    onCheckedChange={() => toggleStep(k, false)}
                    aria-label={t('MG.factory.profile.removeStep')}
                  />
                </li>
              ))}
            </ol>
            {catalog.default.some((k) => !form.steps.includes(k)) && (
              <div className="mt-2 flex flex-col gap-1 text-sm">
                <span className="text-xs text-muted-foreground">
                  {t('MG.factory.profile.unused')}
                </span>
                {catalog.default
                  .filter((k) => !form.steps.includes(k))
                  .map((k) => (
                    <label key={k} className="flex items-center gap-2 px-2 text-muted-foreground">
                      <Checkbox checked={false} onCheckedChange={() => toggleStep(k, true)} />
                      {catalog.actions[k]}
                    </label>
                  ))}
              </div>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              {t('MG.factory.profile.stepsHint')}
            </p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={() => setForm(null)}>
            {t('MG.common.cancel')}
          </Button>
          <Button disabled={!valid} onClick={save}>
            {t('MG.common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
      {adding && tb && (
        <CodeDialog
          field={adding.field}
          label={t(`MG.factory.sn.${adding.key}`)}
          tables={tb}
          onClose={() => setAdding(null)}
          onChanged={(code) => {
            tables.reload();
            if (code) {
              const p = form.prefix.slice();
              p[adding.i] = code;
              set({ prefix: p });
            }
          }}
        />
      )}
    </Dialog>
  );
}

// Add a value to one field of the SN table, on a code that is still unused. Built-in values can't be changed here.
function CodeDialog({
  field,
  label,
  tables,
  onClose,
  onChanged,
}: {
  field: string;
  label: string;
  tables: Tables;
  onClose: () => void;
  onChanged: (code?: string) => void;
}) {
  const t = useTranslate();
  const text = useMgErrorText();
  const [tb, setTb] = useState(tables);
  const free = tb.free?.[field] || [];
  const custom = Object.entries(tb.custom?.[field] || {}).sort(([a], [b]) => a.localeCompare(b));
  const [code, setCode] = useState(free[0] || '');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: string, body: Record<string, string>, picked?: string) => {
    setBusy(true);
    try {
      const r = await mgCall<Tables>(fn, body);
      setTb(r);
      toast.success(t('MG.common.done'));
      onChanged(picked);
      return r;
    } catch (e: any) {
      toast.error(text(String(e?.message || e)));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('MG.factory.code.add', { f: label })}</DialogTitle>
          <DialogDescription>{t('MG.factory.code.hint', { n: free.length })}</DialogDescription>
        </DialogHeader>
        {free.length ? (
          <div className="grid grid-cols-[150px_1fr] gap-2">
            <Field label={t('MG.factory.code.code')}>
              <Select value={code} onValueChange={setCode}>
                <SelectTrigger className="w-full" aria-label={t('MG.factory.code.code')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {free.map((c) => (
                    <SelectItem key={c} value={c}>
                      <span className="font-mono">{c}</span>
                      {field === 'models' ? ` ${tb.classes?.[c[0]] || ''}` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t('MG.factory.code.name')}>
              <Input
                value={name}
                maxLength={40}
                data-code-name
                placeholder={t(`MG.factory.code.ph.${field}`)}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{t('MG.factory.code.full')}</p>
        )}
        {custom.length > 0 && (
          <div className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">{t('MG.factory.code.added')}</span>
            {custom.map(([c, n]) => (
              <div key={c} className="flex items-center justify-between rounded border px-2 py-1">
                <span>
                  <span className="font-mono">{c}</span> {n}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={busy}
                  aria-label={t('MG.common.delete')}
                  onClick={() => run('factory/code_delete', { field, code: c })}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            {t('MG.common.close')}
          </Button>
          <Button
            disabled={busy || !code || !name.trim()}
            onClick={async () => {
              if (await run('factory/code_save', { field, code, name: name.trim() }, code))
                onClose();
            }}
          >
            {t('MG.factory.code.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ======================= firmware library =======================
function FwTab({
  fws,
  loading,
  canWrite,
  reload,
}: {
  fws?: Fw[];
  loading: boolean;
  canWrite: boolean;
  reload: () => void;
}) {
  const t = useTranslate();
  const act = useMgAction();
  const text = useMgErrorText();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState('');
  const [version, setVersion] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const upload = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000)
        bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const sha256 = [...new Uint8Array(digest)]
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      await mgCall('factory/fw_upload', {
        name: name.trim(),
        version: version.trim(),
        note: note.trim() || file.name,
        data_b64: btoa(bin),
        sha256,
      });
      toast.success(t('MG.common.done'));
      setOpen(false);
      setFile(null);
      setName('');
      setVersion('');
      setNote('');
      reload();
    } catch (e: any) {
      toast.error(text(String(e?.message || e)));
    } finally {
      setBusy(false);
    }
  };

  const columns: MgColumn<Fw>[] = [
    {
      key: 'name',
      title: t('MG.factory.fw.name'),
      render: (r) => (
        <div>
          <div className="font-medium">
            {r.name} <span className="font-mono">{r.version}</span>
          </div>
          {r.note && <div className="text-xs text-muted-foreground">{r.note}</div>}
        </div>
      ),
    },
    { key: 'size', title: t('MG.factory.fw.size'), render: (r) => fmtSize(r.size) },
    {
      key: 'addr',
      title: t('MG.factory.fw.addr'),
      render: (r) => <span className="font-mono">{hex(r.flash_addr)}</span>,
    },
    {
      key: 'sha',
      title: 'SHA-256',
      render: (r) => (
        <span className="font-mono text-xs" title={r.sha256}>
          {r.sha256.slice(0, 16)}…
        </span>
      ),
    },
    {
      key: 'by',
      title: t('MG.factory.fw.uploaded'),
      render: (r) => (
        <div>
          <div>{fmtTime(r.created)}</div>
          <div className="text-xs text-muted-foreground">{r.created_by}</div>
        </div>
      ),
    },
    {
      key: 'state',
      title: t('MG.common.status'),
      render: (r) =>
        r.enabled ? (
          <Badge variant="success">{t('MG.factory.on')}</Badge>
        ) : (
          <Badge variant="muted">{t('MG.factory.off')}</Badge>
        ),
    },
    {
      key: 'ops',
      title: '',
      render: (r) =>
        canWrite && (
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              if (await act('factory/fw_enable', { fw_id: r.id, enabled: !r.enabled })) reload();
            }}
          >
            {r.enabled ? t('MG.factory.disable') : t('MG.factory.enable')}
          </Button>
        ),
    },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{t('MG.factory.fw.hint')}</p>
        {canWrite && (
          <Button size="sm" onClick={() => setOpen(true)}>
            <Upload /> {t('MG.factory.fw.upload')}
          </Button>
        )}
      </div>
      <MgTable
        columns={columns}
        rows={fws}
        rowKey={(r) => r.id}
        loading={loading}
        empty={t('MG.factory.fw.empty')}
      />
      <Dialog open={open} onOpenChange={(o) => !busy && setOpen(o)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('MG.factory.fw.upload')}</DialogTitle>
            <DialogDescription>{t('MG.factory.fw.uploadHint')}</DialogDescription>
          </DialogHeader>
          <input
            type="file"
            accept=".bin,application/octet-stream"
            aria-label={t('MG.factory.fw.file')}
            className="text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-background file:px-3 file:py-1.5 file:text-sm"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
          />
          {file && (
            <p className="text-xs text-muted-foreground">
              {file.name} · {fmtSize(file.size)}
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Input
              value={name}
              maxLength={80}
              placeholder={t('MG.factory.fw.namePlaceholder')}
              onChange={(e) => setName(e.target.value)}
            />
            <Input
              value={version}
              maxLength={40}
              placeholder={t('MG.factory.fw.versionPlaceholder')}
              onChange={(e) => setVersion(e.target.value)}
            />
          </div>
          <Input
            value={note}
            maxLength={200}
            placeholder={t('MG.account.note')}
            onChange={(e) => setNote(e.target.value)}
          />
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>
              {t('MG.common.cancel')}
            </Button>
            <Button
              disabled={
                busy ||
                !file ||
                file.size < 1024 ||
                file.size > 1048576 ||
                !name.trim() ||
                !version.trim()
              }
              onClick={upload}
            >
              {t('MG.factory.fw.upload')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ======================= flash records =======================
function UnitsTab() {
  const t = useTranslate();
  const [sn, setSn] = useState('');
  const [task, setTask] = useState('');
  const [state, setState] = useState('all');
  const list = useMg<{ today: { ok: number; failed: number }; rows: Unit[] }>('factory/units', {
    sn: sn || undefined,
    task_no: task || undefined,
    state: state === 'all' ? undefined : state,
    limit: 200,
  });
  const columns: MgColumn<Unit>[] = [
    { key: 'time', title: t('MG.log.time'), render: (r) => fmtTime(r.finished || r.created) },
    { key: 'sn', title: 'SN', render: (r) => <span className="font-mono">{r.sn}</span> },
    { key: 'model', title: t('MG.factory.task.model'), render: (r) => r.model || '—' },
    {
      key: 'task',
      title: t('MG.factory.task.no'),
      render: (r) => <span className="font-mono">{r.task_no || '—'}</span>,
    },
    {
      key: 'state',
      title: t('MG.log.result'),
      render: (r) => (
        <div>
          <Badge
            variant={r.state === 'ok' ? 'success' : r.state === 'failed' ? 'destructive' : 'muted'}
          >
            {t(
              `MG.factory.unit.${['ok', 'failed', 'allocated'].includes(r.state) ? r.state : 'other'}`,
            )}
          </Badge>
          {r.state === 'failed' && r.detail?.error && (
            <div className="mt-0.5 max-w-[280px] whitespace-normal text-xs text-destructive">
              {[r.detail.stage, r.detail.error].filter(Boolean).join('：')}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'cards',
      title: t('MG.factory.task.cards'),
      render: (r) =>
        r.cards?.length ? <span className="font-mono text-xs">{r.cards.join(' ')}</span> : '—',
    },
    {
      key: 'op',
      title: t('MG.factory.unit.op'),
      render: (r) => (
        <div>
          <div>{r.op}</div>
          <div className="text-xs text-muted-foreground">{r.station}</div>
        </div>
      ),
    },
    {
      key: 'dur',
      title: t('MG.factory.unit.duration'),
      render: (r) => (r.detail?.duration_ms ? `${Math.round(r.detail.duration_ms / 1000)} s` : '—'),
    },
    { key: 'n', title: t('MG.factory.unit.attempts'), render: (r) => r.attempts },
  ];
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        {list.data && (
          <>
            <Stat label={t('MG.factory.unit.todayOk')} value={list.data.today.ok} />
            <Stat
              label={t('MG.factory.unit.todayFailed')}
              value={list.data.today.failed}
              tone={list.data.today.failed ? 'warn' : undefined}
            />
          </>
        )}
        <MgSearch onSearch={setSn} placeholder={t('MG.log.searchSn')} className="w-48" />
        <MgSearch
          onSearch={(v) => setTask(v.toUpperCase())}
          placeholder={t('MG.factory.unit.searchTask')}
          className="w-48"
        />
        <Select value={state} onValueChange={setState}>
          <SelectTrigger className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('MG.common.all')}</SelectItem>
            {['ok', 'failed', 'allocated'].map((s) => (
              <SelectItem key={s} value={s}>
                {t(`MG.factory.unit.${s}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <ReloadButton onClick={list.reload} loading={list.loading} />
      </div>
      <MgError error={list.error} />
      <MgTable
        columns={columns}
        rows={list.data?.rows}
        rowKey={(r) => r.id}
        loading={list.loading}
        empty={t('MG.factory.unit.empty')}
      />
    </>
  );
}

// ======================= production-line accounts =======================
function OpsTab({ canWrite }: { canWrite: boolean }) {
  const t = useTranslate();
  const act = useMgAction();
  const list = useMg<{ rows: Op[] }>('factory/ops');
  const [edit, setEdit] = useState<null | { name: string; isNew: boolean }>(null);
  const [name, setName] = useState('');
  const [pass, setPass] = useState('');
  const close = () => {
    setEdit(null);
    setName('');
    setPass('');
  };
  const columns: MgColumn<Op>[] = [
    {
      key: 'name',
      title: t('MG.factory.op.name'),
      render: (r) => <span className="font-medium">{r.name}</span>,
    },
    {
      key: 'role',
      title: t('MG.account.role'),
      render: (r) => t(`MG.factory.op.${r.role === 'engineer' ? 'engineer' : 'operator'}`),
    },
    {
      key: 'state',
      title: t('MG.common.status'),
      render: (r) =>
        r.disabled ? (
          <Badge variant="destructive">{t('MG.account.disabled')}</Badge>
        ) : (
          <Badge variant="success">{t('MG.account.enabled')}</Badge>
        ),
    },
    { key: 'login', title: t('MG.account.lastLogin'), render: (r) => fmtTime(r.last_login) },
    { key: 'by', title: t('MG.factory.op.createdBy'), render: (r) => r.created_by || '—' },
    {
      key: 'ops',
      title: '',
      render: (r) =>
        canWrite &&
        r.role === 'operator' && (
          <div className="flex justify-end gap-1">
            <Button
              size="sm"
              variant="ghost"
              title={t('MG.account.resetPassword')}
              onClick={() => setEdit({ name: r.name, isNew: false })}
            >
              <KeyRound className="size-4" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                if (await act('factory/op_save', { name: r.name, disabled: !r.disabled }))
                  list.reload();
              }}
            >
              {r.disabled ? t('MG.account.enable') : t('MG.account.disable')}
            </Button>
          </div>
        ),
    },
  ];
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{t('MG.factory.op.hint')}</p>
        {canWrite && (
          <Button size="sm" onClick={() => setEdit({ name: '', isNew: true })}>
            <Plus /> {t('MG.factory.op.create')}
          </Button>
        )}
      </div>
      <MgError error={list.error} />
      <MgTable
        columns={columns}
        rows={list.data?.rows}
        rowKey={(r) => r.id}
        loading={list.loading}
        empty={t('MG.factory.op.empty')}
      />
      <Dialog open={!!edit} onOpenChange={(o) => !o && close()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {edit?.isNew ? t('MG.factory.op.create') : t('MG.account.resetPassword')}
            </DialogTitle>
            <DialogDescription>{t('MG.factory.op.formHint')}</DialogDescription>
          </DialogHeader>
          <Input
            value={edit?.isNew ? name : edit?.name || ''}
            disabled={!edit?.isNew}
            maxLength={40}
            autoComplete="off"
            placeholder={t('MG.factory.op.namePlaceholder')}
            onChange={(e) => setName(e.target.value)}
          />
          <Input
            value={pass}
            className="font-mono"
            autoComplete="off"
            placeholder={t('MG.account.passwordRule')}
            onChange={(e) => setPass(e.target.value)}
          />
          <DialogFooter>
            <Button variant="outline" onClick={close}>
              {t('MG.common.cancel')}
            </Button>
            <Button
              disabled={
                pass.length < 10 || (edit?.isNew && !/^[A-Za-z0-9_.@-]{2,40}$/.test(name.trim()))
              }
              onClick={async () => {
                const ok = await act('factory/op_save', {
                  name: edit?.isNew ? name.trim() : edit?.name,
                  pass,
                });
                if (ok) {
                  close();
                  list.reload();
                }
              }}
            >
              {t('MG.common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ======================= nameplate labels (TSPL) =======================
interface LabelRow {
  id: string;
  name: string;
  width_mm: number;
  height_mm: number;
  dpi: number;
  elements: number;
  updated: string | null;
  updated_by: string;
}
interface Presets {
  presets: { name: string; tpl: LabelTpl }[];
  default_vars: Record<string, string>;
  sample: Record<string, string>;
}

function LabelsTab({ canWrite }: { canWrite: boolean }) {
  const t = useTranslate();
  const act = useMgAction();
  const text = useMgErrorText();
  const list = useMg<{ rows: LabelRow[] }>('factory/labels');
  const presets = useMg<Presets>('factory/label_presets');
  const [doc, setDoc] = useState<LabelDoc | null>(null);
  const sample = useMemo(
    () => ({ ...(presets.data?.sample || {}), ...(presets.data?.default_vars || {}) }),
    [presets.data],
  );
  const open = async (id: string) => {
    try {
      const r = await mgCall('factory/label_get', { id });
      setDoc({ id: r.id, name: r.name, note: r.note, tpl: r.tpl });
    } catch (e: any) {
      toast.error(text(String(e?.message || e)));
    }
  };
  const columns: MgColumn<LabelRow>[] = [
    {
      key: 'name',
      title: t('MG.label.name'),
      render: (r) => <span className="font-medium">{r.name}</span>,
    },
    {
      key: 'size',
      title: t('MG.label.paper'),
      render: (r) => `${r.width_mm} × ${r.height_mm} mm · ${r.dpi} dpi`,
    },
    { key: 'n', title: t('MG.label.elements'), render: (r) => r.elements },
    {
      key: 'upd',
      title: t('MG.factory.updated'),
      render: (r) => (
        <div>
          <div>{fmtTime(r.updated)}</div>
          <div className="text-xs text-muted-foreground">{r.updated_by}</div>
        </div>
      ),
    },
    {
      key: 'ops',
      title: '',
      render: (r) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="ghost" title={t('MG.factory.edit')} onClick={() => open(r.id)}>
            <Pencil className="size-4" />
          </Button>
          {canWrite && (
            <Button
              size="sm"
              variant="ghost"
              title={t('MG.common.delete')}
              onClick={async () => {
                if (await act('factory/label_delete', { id: r.id })) list.reload();
              }}
            >
              <Trash2 className="size-4" />
            </Button>
          )}
        </div>
      ),
    },
  ];
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{t('MG.label.hint')}</p>
        {canWrite && (
          <div className="flex gap-2">
            {(presets.data?.presets || []).map((p) => (
              <Button
                key={p.name}
                size="sm"
                variant="outline"
                onClick={() => setDoc({ name: p.name, tpl: p.tpl })}
              >
                <Plus /> {t('MG.label.fromPreset', { name: p.name })}
              </Button>
            ))}
            <Button size="sm" onClick={() => setDoc({ name: '', tpl: BLANK_TPL })}>
              <Plus /> {t('MG.label.createBlank')}
            </Button>
          </div>
        )}
      </div>
      <MgError error={list.error} />
      <MgTable
        columns={columns}
        rows={list.data?.rows}
        rowKey={(r) => r.id}
        loading={list.loading}
        empty={t('MG.label.empty')}
        onRowClick={(r) => open(r.id)}
      />
      {doc && (
        <LabelEditor
          doc={doc}
          sample={sample}
          canWrite={canWrite}
          onClose={() => setDoc(null)}
          onSaved={() => {
            setDoc(null);
            list.reload();
          }}
        />
      )}
    </>
  );
}
