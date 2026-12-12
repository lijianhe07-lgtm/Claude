'use client';

import React, { useState } from 'react';
import { useTranslate } from '@refinedev/core';
import { KeyRound, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@lib/client/components/ui/badge';
import { Button } from '@lib/client/components/ui/button';
import { Checkbox } from '@lib/client/components/ui/checkbox';
import { Input } from '@lib/client/components/ui/input';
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
import { AppTag } from '@lib/client/mg/app-switcher';
import { useMgSession } from '@lib/client/mg/session';
import {
  ConfirmAction,
  type MgColumn,
  MgError,
  MgPage,
  MgTable,
  ReloadButton,
  useMgAction,
  useMgErrorText,
} from '@lib/client/mg/ui';

interface Account {
  id: string;
  email: string;
  name: string;
  role: string;
  apps: string[];
  perms: string[];
  readonly: boolean;
  batch_prefixes: string[];
  disabled: boolean;
  note: string;
  created: string | null;
  created_by: string;
  last_login: string | null;
}
interface ListData {
  rows: Account[];
  roles: string[];
  perms: string[];
  role_default_perms: Record<string, string[]>;
}
interface Form {
  id?: string;
  email: string;
  password: string;
  name: string;
  role: string;
  apps: string[];
  perms: string[];
  readonly: boolean;
  batch: string;
  note: string;
}

/** Pages that cannot be filtered by App or batch: only for accounts without such a limit. */
const UNSCOPED_ONLY = ['full', 'firmware'];

export const Accounts = () => {
  const t = useTranslate();
  const act = useMgAction();
  const list = useMg<ListData>('accounts/list');
  const [form, setForm] = useState<Form | null>(null);
  const [pwFor, setPwFor] = useState<Account | null>(null);
  const [del, setDel] = useState<Account | null>(null);
  const d = list.data;

  const blank = (): Form => ({
    email: '',
    password: '',
    name: '',
    role: 'operator',
    apps: [],
    perms: d?.role_default_perms.operator || [],
    readonly: false,
    batch: '',
    note: '',
  });

  const columns: MgColumn<Account>[] = [
    {
      key: 'email',
      title: t('MG.account.email'),
      render: (r) => (
        <div>
          <div className="font-medium">{r.email}</div>
          {(r.name || r.note) && (
            <div className="text-xs text-muted-foreground">
              {[r.name, r.note].filter(Boolean).join(' · ')}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'role',
      title: t('MG.account.role'),
      render: (r) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant={r.role === 'super' ? 'default' : 'secondary'}>
            {t(`MG.accountRole.${r.role}`)}
          </Badge>
          {r.readonly && <Badge variant="outline">{t('MG.account.readonly')}</Badge>}
        </div>
      ),
    },
    {
      key: 'apps',
      title: t('MG.account.apps'),
      render: (r) =>
        r.apps.length ? (
          <div className="flex flex-col gap-0.5">
            {r.apps.map((a) => (
              <AppTag key={a} code={a} />
            ))}
          </div>
        ) : (
          t('MG.account.allApps')
        ),
    },
    {
      key: 'perms',
      title: t('MG.account.perms'),
      className: 'max-w-[280px] whitespace-normal',
      render: (r) => (
        <div className="text-sm">
          {r.role === 'super'
            ? t('MG.account.everything')
            : r.perms.map((p) => t(`MG.perm.${p}`)).join('、') || '—'}
          {r.batch_prefixes.length > 0 && (
            <div className="text-xs text-muted-foreground">
              {t('MG.account.batchOnly', { v: r.batch_prefixes.join(', ') })}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      title: t('MG.common.status'),
      render: (r) =>
        r.disabled ? (
          <Badge variant="destructive">{t('MG.account.disabled')}</Badge>
        ) : (
          <Badge variant="success">{t('MG.account.enabled')}</Badge>
        ),
    },
    { key: 'login', title: t('MG.account.lastLogin'), render: (r) => fmtTime(r.last_login) },
    {
      key: 'ops',
      title: '',
      render: (r) => (
        <div className="flex justify-end gap-1">
          <Button
            size="sm"
            variant="ghost"
            title={t('MG.account.edit')}
            onClick={() =>
              setForm({
                id: r.id,
                email: r.email,
                password: '',
                name: r.name,
                role: r.role,
                apps: r.apps,
                perms: r.perms,
                readonly: r.readonly,
                batch: r.batch_prefixes.join(', '),
                note: r.note,
              })
            }
          >
            <Pencil className="size-4" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            title={t('MG.account.resetPassword')}
            onClick={() => setPwFor(r)}
          >
            <KeyRound className="size-4" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              if (await act('accounts/set_disabled', { id: r.id, disabled: !r.disabled }))
                list.reload();
            }}
          >
            {r.disabled ? t('MG.account.enable') : t('MG.account.disable')}
          </Button>
          <Button size="sm" variant="ghost" title={t('MG.common.delete')} onClick={() => setDel(r)}>
            <Trash2 className="size-4" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <MgPage
      title={t('MG.account.title')}
      description={t('MG.account.description')}
      actions={
        <>
          <Button size="sm" onClick={() => setForm(blank())} disabled={!d}>
            <Plus /> {t('MG.account.create')}
          </Button>
          <ReloadButton onClick={list.reload} loading={list.loading} />
        </>
      }
    >
      <MgError error={list.error} />
      <MgTable
        columns={columns}
        rows={d?.rows}
        rowKey={(r) => r.id}
        loading={list.loading}
        empty={t('MG.account.empty')}
      />
      {form && d && (
        <AccountDialog
          form={form}
          setForm={setForm}
          meta={d}
          onDone={() => {
            setForm(null);
            list.reload();
          }}
        />
      )}
      <PasswordDialog account={pwFor} onClose={() => setPwFor(null)} />
      <ConfirmAction
        open={!!del}
        onOpenChange={(o) => !o && setDel(null)}
        destructive
        title={t('MG.account.confirmDelete', { email: del?.email })}
        description={t('MG.account.deleteHint')}
        run={async () => {
          await mgCall('accounts/delete', { id: del?.id });
          toast.success(t('MG.common.done'));
          list.reload();
        }}
      />
    </MgPage>
  );
};

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[110px_1fr] items-start gap-x-3">
      <span className="pt-2 text-sm text-muted-foreground">{label}</span>
      <div>{children}</div>
    </div>
  );
}

function AccountDialog({
  form,
  setForm,
  meta,
  onDone,
}: {
  form: Form;
  setForm: (f: Form | null) => void;
  meta: ListData;
  onDone: () => void;
}) {
  const t = useTranslate();
  const text = useMgErrorText();
  const { me } = useMgSession();
  const [busy, setBusy] = useState(false);
  const isNew = !form.id;
  const set = (p: Partial<Form>) => setForm({ ...form, ...p });
  const batchList = form.batch
    .split(/[,\s，]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const scoped = form.role !== 'super' && (form.apps.length > 0 || batchList.length > 0);
  const toggle = (arr: string[], v: string, on: boolean) =>
    on ? [...new Set([...arr, v])] : arr.filter((x) => x !== v);
  const valid =
    (!isNew ||
      (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim()) && form.password.length >= 10)) &&
    (form.role !== 'operator' || form.apps.length > 0);

  const save = async () => {
    setBusy(true);
    try {
      const body = {
        id: form.id,
        email: form.email.trim(),
        password: form.password,
        name: form.name,
        role: form.role,
        apps: form.apps,
        perms: form.perms.filter((p) => !scoped || !UNSCOPED_ONLY.includes(p)),
        readonly: form.readonly,
        batch_prefixes: batchList,
        note: form.note,
      };
      await mgCall(isNew ? 'accounts/create' : 'accounts/update', body);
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
      <DialogContent className="sm:max-w-2xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isNew ? t('MG.account.create') : t('MG.account.edit')}</DialogTitle>
          <DialogDescription>{t('MG.account.formHint')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Row label={t('MG.account.email')}>
            <Input
              type="email"
              value={form.email}
              disabled={!isNew}
              autoComplete="off"
              onChange={(e) => set({ email: e.target.value })}
              placeholder="name@example.com"
            />
          </Row>
          {isNew && (
            <Row label={t('MG.account.password')}>
              <Input
                type="text"
                value={form.password}
                autoComplete="off"
                className="font-mono"
                onChange={(e) => set({ password: e.target.value })}
                placeholder={t('MG.account.passwordRule')}
              />
            </Row>
          )}
          <Row label={t('MG.account.name')}>
            <Input
              value={form.name}
              maxLength={60}
              onChange={(e) => set({ name: e.target.value })}
              placeholder={t('MG.account.namePlaceholder')}
            />
          </Row>
          <Row label={t('MG.account.role')}>
            <Select
              value={form.role}
              onValueChange={(role) =>
                set({
                  role,
                  perms: meta.role_default_perms[role] || [],
                  readonly: role === 'super' ? false : form.readonly,
                })
              }
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {meta.roles.map((r) => (
                  <SelectItem key={r} value={r}>
                    {t(`MG.accountRole.${r}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="mt-1 text-xs text-muted-foreground">
              {t(`MG.accountRoleHint.${form.role}`)}
            </p>
          </Row>
          {form.role !== 'super' && (
            <>
              <Row label={t('MG.account.apps')}>
                <div className="flex flex-wrap gap-x-5 gap-y-2 pt-2">
                  {(me?.apps || []).map((a) => (
                    <label key={a.code} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={form.apps.includes(a.code)}
                        onCheckedChange={(v) => set({ apps: toggle(form.apps, a.code, !!v) })}
                      />
                      <AppTag code={a.code} />
                    </label>
                  ))}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {form.role === 'operator'
                    ? t('MG.account.appsRequired')
                    : t('MG.account.appsHint')}
                </p>
              </Row>
              <Row label={t('MG.account.batch')}>
                <Input
                  value={form.batch}
                  onChange={(e) => set({ batch: e.target.value })}
                  placeholder={t('MG.account.batchPlaceholder')}
                />
                <p className="mt-1 text-xs text-muted-foreground">{t('MG.account.batchHint')}</p>
              </Row>
              <Row label={t('MG.account.perms')}>
                <div className="grid grid-cols-2 gap-x-5 gap-y-2 pt-2">
                  {meta.perms.map((p) => {
                    const blocked = scoped && UNSCOPED_ONLY.includes(p);
                    return (
                      <label
                        key={p}
                        className={`flex items-center gap-2 text-sm ${blocked ? 'opacity-50' : ''}`}
                      >
                        <Checkbox
                          disabled={blocked}
                          checked={!blocked && form.perms.includes(p)}
                          onCheckedChange={(v) => set({ perms: toggle(form.perms, p, !!v) })}
                        />
                        {t(`MG.perm.${p}`)}
                      </label>
                    );
                  })}
                </div>
                {scoped && (
                  <p className="mt-1 text-xs text-muted-foreground">{t('MG.account.scopedHint')}</p>
                )}
              </Row>
              <Row label={t('MG.account.readonly')}>
                <label className="flex items-center gap-2 pt-2 text-sm">
                  <Checkbox
                    checked={form.readonly}
                    onCheckedChange={(v) => set({ readonly: !!v })}
                  />
                  {t('MG.account.readonlyHint')}
                </label>
              </Row>
            </>
          )}
          <Row label={t('MG.account.note')}>
            <Input
              value={form.note}
              maxLength={200}
              onChange={(e) => set({ note: e.target.value })}
              placeholder={t('MG.common.optional')}
            />
          </Row>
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
  );
}

function PasswordDialog({ account, onClose }: { account: Account | null; onClose: () => void }) {
  const t = useTranslate();
  const act = useMgAction();
  const [pw, setPw] = useState('');
  const close = () => {
    setPw('');
    onClose();
  };
  return (
    <Dialog open={!!account} onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('MG.account.resetPassword')}</DialogTitle>
          <DialogDescription>
            {t('MG.account.resetHint', { email: account?.email })}
          </DialogDescription>
        </DialogHeader>
        <Input
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          className="font-mono"
          autoComplete="off"
          placeholder={t('MG.account.passwordRule')}
        />
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            {t('MG.common.cancel')}
          </Button>
          <Button
            disabled={pw.length < 10}
            onClick={async () => {
              if (await act('accounts/set_password', { id: account?.id, password: pw })) close();
            }}
          >
            {t('MG.common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
