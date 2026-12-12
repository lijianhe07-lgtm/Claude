'use client';

import React, { useState } from 'react';
import { useTranslate } from '@refinedev/core';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@lib/client/components/ui/button';
import { Input } from '@lib/client/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@lib/client/components/ui/dialog';
import { mgCall, useMg } from '@lib/client/mg/api';
import { useMgSession } from '@lib/client/mg/session';
import {
  ConfirmAction,
  type MgColumn,
  MgError,
  MgPage,
  MgTable,
  ReloadButton,
  useMgErrorText,
} from '@lib/client/mg/ui';

interface AppRow {
  code: string;
  name: string;
  theme: { primary?: string; primary_dark?: string };
  logo: string;
  chargers: number;
  users: number;
}
interface Form {
  create: boolean;
  code: string;
  name: string;
  primary: string;
  primary_dark: string;
  logo: string;
}
const MAX_LOGO_BYTES = 150 * 1024;

const Swatch = ({ color }: { color?: string }) =>
  color ? (
    <span className="inline-flex items-center gap-1.5 font-mono text-xs">
      <span className="size-4 rounded border border-border" style={{ background: color }} />
      {color}
    </span>
  ) : (
    <span className="text-muted-foreground">—</span>
  );

export const Apps = () => {
  const t = useTranslate();
  const { reload: reloadSession } = useMgSession();
  const list = useMg<{ rows: AppRow[] }>('apps/list');
  const [form, setForm] = useState<Form | null>(null);
  const [del, setDel] = useState<AppRow | null>(null);
  const reload = () => {
    list.reload();
    reloadSession(); // the sidebar switcher and the skin use the same data
  };

  const columns: MgColumn<AppRow>[] = [
    {
      key: 'name',
      title: t('MG.app.name'),
      render: (r) => (
        <div className="flex items-center gap-3">
          {r.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={r.logo} alt="" className="h-8 max-w-24 object-contain" />
          ) : (
            <span
              className="flex size-8 items-center justify-center rounded-md text-sm font-bold text-white"
              style={{ background: r.theme?.primary || '#888' }}
            >
              {r.name.slice(0, 1).toUpperCase()}
            </span>
          )}
          <div>
            <div className="font-medium">{r.name}</div>
            <div className="font-mono text-xs text-muted-foreground">{r.code}</div>
          </div>
        </div>
      ),
    },
    { key: 'c1', title: t('MG.app.primary'), render: (r) => <Swatch color={r.theme?.primary} /> },
    {
      key: 'c2',
      title: t('MG.app.primaryDark'),
      render: (r) => <Swatch color={r.theme?.primary_dark} />,
    },
    { key: 'chargers', title: t('MG.app.chargers'), render: (r) => r.chargers },
    { key: 'users', title: t('MG.app.users'), render: (r) => r.users },
    {
      key: 'ops',
      title: '',
      render: (r) => (
        <div className="flex justify-end gap-1">
          <Button
            size="sm"
            variant="ghost"
            title={t('MG.app.edit')}
            onClick={() =>
              setForm({
                create: false,
                code: r.code,
                name: r.name,
                primary: r.theme?.primary || '#259c9a',
                primary_dark: r.theme?.primary_dark || r.theme?.primary || '#19f0c4',
                logo: r.logo || '',
              })
            }
          >
            <Pencil className="size-4" />
          </Button>
          {r.code !== 'chargemax' && (
            <Button
              size="sm"
              variant="ghost"
              title={t('MG.common.delete')}
              onClick={() => setDel(r)}
            >
              <Trash2 className="size-4" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <MgPage
      title={t('MG.app.title')}
      description={t('MG.app.description')}
      actions={
        <>
          <Button
            size="sm"
            onClick={() =>
              setForm({
                create: true,
                code: '',
                name: '',
                primary: '#1d5fd1',
                primary_dark: '#5b9bff',
                logo: '',
              })
            }
          >
            <Plus /> {t('MG.app.create')}
          </Button>
          <ReloadButton onClick={list.reload} loading={list.loading} />
        </>
      }
    >
      <MgError error={list.error} />
      <MgTable
        columns={columns}
        rows={list.data?.rows}
        rowKey={(r) => r.code}
        loading={list.loading}
      />
      <p className="text-sm text-muted-foreground">{t('MG.app.integrationHint')}</p>
      {form && (
        <AppDialog
          form={form}
          setForm={setForm}
          onDone={() => {
            setForm(null);
            reload();
          }}
        />
      )}
      <ConfirmAction
        open={!!del}
        onOpenChange={(o) => !o && setDel(null)}
        destructive
        title={t('MG.app.confirmDelete', { name: del?.name })}
        description={t('MG.app.deleteHint')}
        run={async () => {
          await mgCall('apps/delete', { code: del?.code });
          toast.success(t('MG.common.done'));
          reload();
        }}
      />
    </MgPage>
  );
};

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="color"
        value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : '#000000'}
        onChange={(e) => onChange(e.target.value)}
        className="size-9 cursor-pointer rounded border border-border bg-transparent p-0.5"
        aria-label={label}
      />
      <span className="w-24 text-muted-foreground">{label}</span>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-28 font-mono"
        maxLength={7}
      />
    </label>
  );
}

function AppDialog({
  form,
  setForm,
  onDone,
}: {
  form: Form;
  setForm: (f: Form | null) => void;
  onDone: () => void;
}) {
  const t = useTranslate();
  const text = useMgErrorText();
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<Form>) => setForm({ ...form, ...p });
  const hex = (v: string) => /^#[0-9a-fA-F]{6}$/.test(v);
  const valid =
    /^[a-z][a-z0-9_-]{1,31}$/.test(form.code) &&
    form.name.trim().length > 0 &&
    hex(form.primary) &&
    hex(form.primary_dark);

  const pickLogo = (file?: File) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return toast.error(t('MG.app.logoType'));
    if (file.size > MAX_LOGO_BYTES) return toast.error(t('MG.app.logoSize'));
    const reader = new FileReader();
    reader.onload = () => set({ logo: String(reader.result) });
    reader.readAsDataURL(file);
  };
  const save = async () => {
    setBusy(true);
    try {
      await mgCall('apps/save', {
        create: form.create,
        code: form.code,
        name: form.name.trim(),
        theme: { primary: form.primary, primary_dark: form.primary_dark },
        logo: form.logo,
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
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{form.create ? t('MG.app.create') : t('MG.app.edit')}</DialogTitle>
          <DialogDescription>{t('MG.app.formHint')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input
              value={form.name}
              maxLength={40}
              onChange={(e) => set({ name: e.target.value })}
              placeholder={t('MG.app.name')}
            />
            <Input
              value={form.code}
              disabled={!form.create}
              maxLength={32}
              className="font-mono"
              onChange={(e) => set({ code: e.target.value.toLowerCase() })}
              placeholder={t('MG.app.codePlaceholder')}
            />
          </div>
          <ColorField
            label={t('MG.app.primary')}
            value={form.primary}
            onChange={(v) => set({ primary: v })}
          />
          <ColorField
            label={t('MG.app.primaryDark')}
            value={form.primary_dark}
            onChange={(v) => set({ primary_dark: v })}
          />
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-32 items-center justify-center rounded-md border border-border">
              {form.logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={form.logo} alt="" className="max-h-10 max-w-28 object-contain" />
              ) : (
                <span className="font-bold" style={{ color: form.primary }}>
                  {form.name || 'Logo'}
                </span>
              )}
            </div>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              aria-label={t('MG.app.logo')}
              className="text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-background file:px-3 file:py-1.5 file:text-sm"
              onChange={(e) => pickLogo(e.target.files?.[0])}
            />
            {form.logo && (
              <Button size="sm" variant="ghost" onClick={() => set({ logo: '' })}>
                {t('MG.app.removeLogo')}
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">{t('MG.app.logoHint')}</p>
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
