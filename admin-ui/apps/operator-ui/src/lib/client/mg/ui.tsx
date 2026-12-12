'use client';

import React, { useState } from 'react';
import { useTranslate } from '@refinedev/core';
import { Loader2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@lib/client/components/ui/button';
import { Badge } from '@lib/client/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@lib/client/components/ui/dialog';
import { Textarea } from '@lib/client/components/ui/textarea';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@lib/client/components/ui/table';
import { heading2Style, pageMargin } from '@lib/client/styles/page';
import { tableHeaderRowStyle, tableWrapperStyle } from '@lib/client/styles/table';
import { cn } from '@lib/utils/cn';
import { mgCall } from './api';

/** Error codes produced by the proxy are translated; backend messages are shown as they are. */
export function useMgErrorText() {
  const t = useTranslate();
  return (e: string) =>
    [
      'not_configured',
      'unreachable',
      'login required',
      'forbidden',
      'readonly',
      'account_disabled',
    ].includes(e)
      ? t(`MG.errors.${e.replace(' ', '_')}`)
      : e;
}

export function MgPage({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className={`${pageMargin} ${tableWrapperStyle}`}>
      <div className="flex flex-wrap justify-between items-start gap-3">
        <div>
          <h2 className={heading2Style}>{title}</h2>
          {description && <p className="text-sm text-muted-foreground mt-1">{description}</p>}
        </div>
        <div className="flex flex-wrap gap-2 items-center">{actions}</div>
      </div>
      {children}
    </div>
  );
}

export function MgError({ error }: { error: string | null }) {
  const text = useMgErrorText();
  if (!error) return null;
  return (
    <div
      role="alert"
      className="rounded-md border border-destructive/40 bg-destructive/10 text-sm px-4 py-3"
    >
      {text(error)}
    </div>
  );
}

export interface MgColumn<T> {
  key: string;
  title: React.ReactNode;
  render: (row: T) => React.ReactNode;
  className?: string;
}

export function MgTable<T>({
  columns,
  rows,
  rowKey,
  loading,
  empty,
  onRowClick,
}: {
  columns: MgColumn<T>[];
  rows: T[] | undefined | null;
  rowKey: (row: T) => string;
  loading?: boolean;
  empty?: string;
  onRowClick?: (row: T) => void;
}) {
  const t = useTranslate();
  return (
    <div className="rounded-md border border-border overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow className={tableHeaderRowStyle}>
            {columns.map((c) => (
              <TableHead key={c.key} className={cn('font-semibold whitespace-nowrap', c.className)}>
                {c.title}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {(rows || []).map((r) => (
            <TableRow
              key={rowKey(r)}
              className={onRowClick ? 'cursor-pointer' : undefined}
              onClick={onRowClick ? () => onRowClick(r) : undefined}
            >
              {columns.map((c) => (
                <TableCell key={c.key} className={c.className}>
                  {c.render(r)}
                </TableCell>
              ))}
            </TableRow>
          ))}
          {!rows?.length && (
            <TableRow>
              <TableCell
                colSpan={columns.length}
                className="text-center text-muted-foreground py-10"
              >
                {loading ? (
                  <Loader2 className="size-5 animate-spin inline" />
                ) : (
                  empty || t('MG.common.empty')
                )}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}

export function MgPager({
  page,
  limit,
  total,
  onPage,
}: {
  page: number;
  limit: number;
  total: number;
  onPage: (p: number) => void;
}) {
  const t = useTranslate();
  const pages = Math.max(1, Math.ceil(total / limit));
  return (
    <div className="flex items-center justify-between text-sm text-muted-foreground">
      <span>{t('MG.common.total', { n: total })}</span>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          {t('MG.common.prev')}
        </Button>
        <span>
          {page} / {pages}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
        >
          {t('MG.common.next')}
        </Button>
      </div>
    </div>
  );
}

export function ReloadButton({ onClick, loading }: { onClick: () => void; loading?: boolean }) {
  const t = useTranslate();
  return (
    <Button variant="outline" size="sm" onClick={onClick} title={t('MG.common.refresh')}>
      <RefreshCw className={cn('size-4', loading && 'animate-spin')} />
    </Button>
  );
}

export function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  tone?: 'warn';
}) {
  return (
    <div className="rounded-md border border-border px-4 py-3 min-w-[110px]">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={cn('text-xl font-semibold mt-0.5', tone === 'warn' && 'text-destructive')}>
        {value}
      </div>
    </div>
  );
}

export function OnlineDot({ online }: { online: boolean }) {
  const t = useTranslate();
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span
        className={cn('size-2 rounded-full', online ? 'bg-success' : 'bg-muted-foreground/40')}
      />
      {online ? t('MG.common.online') : t('MG.common.offline')}
    </span>
  );
}

const TONES: Record<
  string,
  'default' | 'secondary' | 'destructive' | 'outline' | 'muted' | 'success'
> = {
  sold: 'success',
  unsold: 'muted',
  scrapped: 'destructive',
  sample: 'secondary',
  pending: 'secondary',
  approved: 'success',
  rejected: 'muted',
  running: 'default',
  paused: 'secondary',
  done: 'success',
  cancelled: 'muted',
  sent: 'default',
  downloading: 'default',
  installing: 'default',
  installed: 'success',
  failed: 'destructive',
  skipped: 'muted',
  owner: 'default',
  family: 'secondary',
  guest: 'outline',
};

/** Coloured tag for a state value; label comes from MG.<ns>.<value>. */
export function StateBadge({ ns, value }: { ns: string; value?: string | null }) {
  const t = useTranslate();
  if (!value) return <span className="text-muted-foreground">—</span>;
  return <Badge variant={TONES[value] || 'outline'}>{t(`MG.${ns}.${value}`)}</Badge>;
}

/**
 * Confirmation dialog for an action that changes data. Optionally asks for a reason.
 * `run` receives the reason; the dialog closes when it resolves.
 */
export function ConfirmAction({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive,
  askReason,
  reasonRequired,
  run,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  destructive?: boolean;
  askReason?: boolean;
  reasonRequired?: boolean;
  run: (reason: string) => Promise<unknown>;
  children?: React.ReactNode;
}) {
  const t = useTranslate();
  const text = useMgErrorText();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      await run(reason.trim());
      setReason('');
      onOpenChange(false);
    } catch (e: any) {
      toast.error(text(String(e?.message || e)));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {children}
        {askReason && (
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t('MG.common.reasonPlaceholder')}
            maxLength={500}
          />
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            {t('MG.common.cancel')}
          </Button>
          <Button
            variant={destructive ? 'destructive' : 'default'}
            onClick={go}
            disabled={busy || (askReason && reasonRequired && !reason.trim())}
          >
            {busy && <Loader2 className="size-4 animate-spin" />}
            {confirmLabel || t('MG.common.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Run a call, toast the outcome, return true on success. */
export function useMgAction() {
  const t = useTranslate();
  const text = useMgErrorText();
  return async <T,>(name: string, body: unknown, okMessage?: string): Promise<T | null> => {
    try {
      const r = await mgCall<T>(name, body);
      toast.success(okMessage || t('MG.common.done'));
      return r;
    } catch (e: any) {
      toast.error(text(String(e?.message || e)));
      return null;
    }
  };
}

/** Search box that reports the value after the user stops typing (or presses Enter). */
export function MgSearch({
  onSearch,
  placeholder,
  className,
}: {
  onSearch: (value: string) => void;
  placeholder: string;
  className?: string;
}) {
  const [value, setValue] = useState('');
  const cb = React.useRef(onSearch);
  cb.current = onSearch;
  const first = React.useRef(true);
  React.useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const id = setTimeout(() => cb.current(value.trim()), 350);
    return () => clearTimeout(id);
  }, [value]);
  return (
    <input
      type="search"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={(e) => e.key === 'Enter' && cb.current(value.trim())}
      placeholder={placeholder}
      aria-label={placeholder}
      className={cn(
        'h-9 w-64 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
        className,
      )}
    />
  );
}
