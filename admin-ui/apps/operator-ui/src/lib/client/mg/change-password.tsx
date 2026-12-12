'use client';

import React, { useState } from 'react';
import { useTranslate } from '@refinedev/core';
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
import { mgCall } from './api';
import { useMgErrorText } from './ui';

/** A sub-account changes its own password. */
export function ChangePasswordDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const t = useTranslate();
  const text = useMgErrorText();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const mismatch = again.length > 0 && next !== again;
  const save = async () => {
    setBusy(true);
    try {
      await mgCall('me/password', { current, password: next });
      toast.success(t('MG.account.passwordChanged'));
      setCurrent('');
      setNext('');
      setAgain('');
      onOpenChange(false);
    } catch (e: any) {
      toast.error(text(String(e?.message || e)));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('MG.account.changePassword')}</DialogTitle>
          <DialogDescription>{t('MG.account.passwordRule')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Input
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            placeholder={t('MG.account.currentPassword')}
          />
          <Input
            type="password"
            autoComplete="new-password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            placeholder={t('MG.account.newPassword')}
          />
          <Input
            type="password"
            autoComplete="new-password"
            value={again}
            onChange={(e) => setAgain(e.target.value)}
            placeholder={t('MG.account.repeatPassword')}
            aria-invalid={mismatch}
          />
          {mismatch && <p className="text-sm text-destructive">{t('MG.account.mismatch')}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
            {t('MG.common.cancel')}
          </Button>
          <Button disabled={busy || !current || next.length < 10 || next !== again} onClick={save}>
            {t('MG.common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
