'use client';

// ChargeMAX station management tab (charging station detail page):
// bound app users (bind / unbind), OCPP 1.6 configuration (GetConfiguration / ChangeConfiguration)
// and permanent deletion. Everything goes through /api/mg/* (mg-app-api), which waits for the
// charger's answer and writes the operation log.
import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMgSession } from '@lib/client/mg/session';
import { useTranslate } from '@refinedev/core';
import { Loader2, Pencil, Trash2, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@lib/client/components/ui/button';
import { Badge } from '@lib/client/components/ui/badge';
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
import {
  ConfirmAction,
  type MgColumn,
  MgError,
  MgSearch,
  MgTable,
  OnlineDot,
  ReloadButton,
  StateBadge,
  useMgErrorText,
} from '@lib/client/mg/ui';

interface Member {
  uid: string;
  email: string;
  name: string;
  role: string;
  enable: boolean;
  exp: string | null;
}
interface StationInfo {
  sn: string;
  exists: boolean;
  online: boolean;
  protocol: string | null;
  factory: { model: string; gen: string; sale_state: string; bindable: boolean } | null;
  members: Member[];
}
interface AppUser {
  uid: string;
  email: string;
  name: string;
  disabled: boolean;
  chargers: { sn: string; role: string }[];
}
interface ConfigKey {
  key: string;
  value: string | null;
  readonly: boolean;
}

/** Standard OCPP 1.6 configuration keys offered as suggestions; any key can still be typed. */
export const OCPP16_STANDARD_KEYS = [
  'HeartbeatInterval',
  'ConnectionTimeOut',
  'MeterValueSampleInterval',
  'MeterValuesSampledData',
  'MeterValuesAlignedData',
  'ClockAlignedDataInterval',
  'StopTxnSampledData',
  'StopTxnAlignedData',
  'AuthorizeRemoteTxRequests',
  'LocalAuthorizeOffline',
  'LocalPreAuthorize',
  'AllowOfflineTxForUnknownId',
  'AuthorizationCacheEnabled',
  'LocalAuthListEnabled',
  'StopTransactionOnEVSideDisconnect',
  'StopTransactionOnInvalidId',
  'UnlockConnectorOnEVSideDisconnect',
  'MinimumStatusDuration',
  'ResetRetries',
  'TransactionMessageAttempts',
  'TransactionMessageRetryInterval',
  'WebSocketPingInterval',
  'BlinkRepeat',
  'LightIntensity',
  'MaxEnergyOnInvalidId',
  'ConnectorPhaseRotation',
];

const STATUS_VARIANT: Record<string, 'success' | 'destructive' | 'secondary' | 'muted'> = {
  Accepted: 'success',
  RebootRequired: 'secondary',
  Rejected: 'destructive',
  NotSupported: 'muted',
};

const Section = ({
  title,
  hint,
  actions,
  children,
}: {
  title: string;
  hint?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) => (
  <section className="flex flex-col gap-3">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 className="text-base font-semibold">{title}</h3>
        {hint && <p className="text-sm text-muted-foreground mt-0.5">{hint}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
    {children}
  </section>
);

export const StationManage = ({ sn }: { sn: string }) => {
  const t = useTranslate();
  const errText = useMgErrorText();
  const router = useRouter();
  const { me } = useMgSession();
  // Wiping a charger is for super admins only (the server enforces it as well).
  const canPurge = !me || me.is_super;
  const info = useMg<StationInfo>('station/info', { sn });
  const { reload } = info;
  const st = info.data;
  const online = !!st?.online;

  // keep the online state fresh so the configuration buttons enable / disable by themselves
  useEffect(() => {
    const id = setInterval(reload, 10_000);
    return () => clearInterval(id);
  }, [reload]);

  // ---- users ----
  const [bindOpen, setBindOpen] = useState(false);
  const [userQ, setUserQ] = useState('');
  const users = useMg<{ total: number; rows: AppUser[] }>(bindOpen ? 'users/list' : null, {
    q: userQ,
    limit: 10,
  });
  const [binding, setBinding] = useState<string | null>(null);
  const [unbind, setUnbind] = useState<Member | null>(null);

  const bindUser = async (u: AppUser) => {
    setBinding(u.uid);
    try {
      const r = await mgCall<{ role: string }>('binds/admin_bind', { sn, uid: u.uid });
      toast.success(t('MG.station.bound', { email: u.email, role: t(`MG.role.${r.role}`) }));
      setBindOpen(false);
      reload();
    } catch (e: any) {
      toast.error(errText(String(e?.message || e)));
    } finally {
      setBinding(null);
    }
  };

  // ---- OCPP 1.6 configuration ----
  const [keys, setKeys] = useState<ConfigKey[] | null>(null);
  const [unknown, setUnknown] = useState<string[]>([]);
  const [readKeys, setReadKeys] = useState('');
  const [reading, setReading] = useState(false);
  const [edit, setEdit] = useState<{ key: string; value: string; fixedKey: boolean } | null>(null);
  const [sending, setSending] = useState(false);
  const [last, setLast] = useState<{ key: string; value: string; status: string } | null>(null);

  const readConfig = async (only?: string[]) => {
    setReading(true);
    try {
      const r = await mgCall<{ keys: ConfigKey[]; unknown: string[] }>('ocpp/get_config', {
        sn,
        keys: only,
      });
      if (only?.length && keys) {
        // merge a partial read into the table that is already shown
        const m = new Map(keys.map((k) => [k.key, k]));
        r.keys.forEach((k) => m.set(k.key, k));
        setKeys([...m.values()]);
      } else {
        setKeys(r.keys);
      }
      setUnknown(r.unknown);
      toast.success(t('MG.station.cfgRead', { n: r.keys.length }));
    } catch (e: any) {
      toast.error(errText(String(e?.message || e)));
    } finally {
      setReading(false);
    }
  };

  const sendChange = async () => {
    if (!edit) return;
    const key = edit.key.trim();
    setSending(true);
    try {
      const r = await mgCall<{ status: string }>('ocpp/change_config', {
        sn,
        key,
        value: edit.value,
      });
      setLast({ key, value: edit.value, status: r.status });
      if (r.status === 'Accepted' || r.status === 'RebootRequired') {
        toast.success(t(`MG.station.status.${r.status}`));
        setKeys((ks) => ks && ks.map((k) => (k.key === key ? { ...k, value: edit.value } : k)));
        setEdit(null);
      } else {
        toast.error(t(`MG.station.status.${r.status}`, {}, r.status));
      }
    } catch (e: any) {
      toast.error(errText(String(e?.message || e)));
    } finally {
      setSending(false);
    }
  };

  // ---- delete ----
  const [delOpen, setDelOpen] = useState(false);
  const [delText, setDelText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const purge = async () => {
    setDeleting(true);
    try {
      await mgCall('station/purge', { sn, confirm: delText.trim() });
      toast.success(t('MG.station.deleted', { sn }));
      router.push('/charging-stations');
    } catch (e: any) {
      toast.error(errText(String(e?.message || e)));
      setDeleting(false);
    }
  };

  const memberCols: MgColumn<Member>[] = [
    {
      key: 'role',
      title: t('MG.station.role'),
      render: (m) => <StateBadge ns="role" value={m.role} />,
    },
    {
      key: 'email',
      title: t('MG.station.account'),
      render: (m) => (
        <div>
          <div>{m.email}</div>
          {m.name && m.name !== m.email && (
            <div className="text-xs text-muted-foreground">{m.name}</div>
          )}
        </div>
      ),
    },
    { key: 'uid', title: 'UID', render: (m) => <span className="font-mono">{m.uid}</span> },
    {
      key: 'act',
      title: '',
      className: 'text-right',
      render: (m) => (
        <Button
          size="sm"
          variant="outline"
          className="text-destructive"
          onClick={() => setUnbind(m)}
        >
          {t('MG.station.unbind')}
        </Button>
      ),
    },
  ];

  const cfgCols: MgColumn<ConfigKey>[] = [
    {
      key: 'key',
      title: t('MG.station.cfgKey'),
      render: (k) => <span className="font-mono">{k.key}</span>,
    },
    {
      key: 'value',
      title: t('MG.station.cfgValue'),
      className: 'whitespace-normal break-all',
      render: (k) => <span className="font-mono">{k.value ?? '—'}</span>,
    },
    {
      key: 'ro',
      title: t('MG.station.cfgReadonly'),
      render: (k) =>
        k.readonly ? (
          <Badge variant="muted">{t('MG.station.readonly')}</Badge>
        ) : (
          t('MG.station.writable')
        ),
    },
    {
      key: 'act',
      title: '',
      className: 'text-right',
      render: (k) =>
        !k.readonly && (
          <Button
            size="sm"
            variant="ghost"
            disabled={!online}
            onClick={() => setEdit({ key: k.key, value: k.value ?? '', fixedKey: true })}
          >
            <Pencil className="size-4" />
            {t('MG.station.cfgEdit')}
          </Button>
        ),
    },
  ];

  const bindBlocked =
    st && (!st.factory ? 'notInFactory' : !st.factory.bindable ? 'notSold' : null);

  return (
    <div className="flex flex-col gap-8">
      <MgError error={info.error} />
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="font-mono font-semibold">{sn}</span>
        {st && <OnlineDot online={online} />}
        {st?.protocol && <Badge variant="outline">{st.protocol}</Badge>}
        {st?.factory && <StateBadge ns="saleState" value={st.factory.sale_state} />}
        <ReloadButton onClick={reload} loading={info.loading} />
      </div>

      {/* ---------- users ---------- */}
      <Section
        title={t('MG.station.usersTitle')}
        hint={t('MG.station.usersHint')}
        actions={
          <Button size="sm" disabled={!st || !!bindBlocked} onClick={() => setBindOpen(true)}>
            <UserPlus className="size-4" />
            {t('MG.station.bindUser')}
          </Button>
        }
      >
        {bindBlocked && (
          <p className="text-sm text-muted-foreground">{t(`MG.station.${bindBlocked}`)}</p>
        )}
        <MgTable
          columns={memberCols}
          rows={st?.members}
          rowKey={(m) => m.uid}
          loading={info.loading && !st}
          empty={t('MG.station.noUsers')}
        />
      </Section>

      {/* ---------- OCPP 1.6 configuration ---------- */}
      <Section
        title={t('MG.station.cfgTitle')}
        hint={online ? t('MG.station.cfgHint') : t('MG.station.cfgOffline')}
        actions={
          <>
            <Button size="sm" disabled={!online || reading} onClick={() => readConfig()}>
              {reading && <Loader2 className="size-4 animate-spin" />}
              {t('MG.station.cfgReadAll')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={!online}
              onClick={() => setEdit({ key: '', value: '', fixedKey: false })}
            >
              {t('MG.station.cfgSend')}
            </Button>
          </>
        }
      >
        <div className="flex flex-wrap gap-2">
          <Input
            className="max-w-md"
            value={readKeys}
            onChange={(e) => setReadKeys(e.target.value)}
            placeholder={t('MG.station.cfgReadKeysPlaceholder')}
            list="mg-ocpp16-keys"
            disabled={!online}
          />
          <Button
            size="sm"
            variant="outline"
            disabled={!online || reading || !readKeys.trim()}
            onClick={() =>
              readConfig(
                readKeys
                  .split(/[,，\s]+/)
                  .map((s) => s.trim())
                  .filter(Boolean),
              )
            }
          >
            {t('MG.station.cfgReadSome')}
          </Button>
        </div>
        <datalist id="mg-ocpp16-keys">
          {OCPP16_STANDARD_KEYS.map((k) => (
            <option key={k} value={k} />
          ))}
        </datalist>
        {last && (
          <p className="text-sm flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground">{t('MG.station.cfgLast')}</span>
            <span className="font-mono">
              {last.key} = {last.value}
            </span>
            <Badge variant={STATUS_VARIANT[last.status] || 'muted'}>{last.status}</Badge>
            <span className="text-muted-foreground">
              {t(`MG.station.status.${last.status}`, {}, last.status)}
            </span>
          </p>
        )}
        {unknown.length > 0 && (
          <p className="text-sm text-muted-foreground">
            {t('MG.station.cfgUnknown', { keys: unknown.join(', ') })}
          </p>
        )}
        {keys && (
          <MgTable
            columns={cfgCols}
            rows={[...keys].sort((a, b) => a.key.localeCompare(b.key))}
            rowKey={(k) => k.key}
            empty={t('MG.station.cfgEmpty')}
          />
        )}
      </Section>

      {/* ---------- delete ---------- */}
      {canPurge && (
        <Section title={t('MG.station.dangerTitle')} hint={t('MG.station.dangerHint')}>
          <div>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                setDelText('');
                setDelOpen(true);
              }}
            >
              <Trash2 className="size-4" />
              {t('MG.station.delete')}
            </Button>
          </div>
        </Section>
      )}

      {/* bind dialog */}
      <Dialog open={bindOpen} onOpenChange={(o) => !binding && setBindOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('MG.station.bindTitle', { sn })}</DialogTitle>
            <DialogDescription>
              {st?.members.some((m) => m.role === 'owner')
                ? t('MG.station.bindAsMember')
                : t('MG.station.bindAsOwner')}
            </DialogDescription>
          </DialogHeader>
          <MgSearch onSearch={setUserQ} placeholder={t('MG.station.userSearch')} />
          <MgError error={users.error} />
          <ul className="flex flex-col divide-y divide-border max-h-80 overflow-y-auto">
            {users.data?.rows.map((u) => {
              const already = st?.members.some((m) => m.uid === u.uid);
              return (
                <li key={u.uid} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <div className="truncate">{u.email}</div>
                    <div className="text-xs text-muted-foreground">
                      UID {u.uid}
                      {u.name && u.name !== u.email ? ` · ${u.name}` : ''}
                      {u.disabled ? ` · ${t('MG.station.userDisabled')}` : ''}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    disabled={!!binding || already || u.disabled}
                    onClick={() => bindUser(u)}
                  >
                    {binding === u.uid && <Loader2 className="size-4 animate-spin" />}
                    {already ? t('MG.station.alreadyBound') : t('MG.station.bind')}
                  </Button>
                </li>
              );
            })}
            {users.data && users.data.rows.length === 0 && (
              <li className="py-6 text-center text-sm text-muted-foreground">
                {t('MG.station.noUserFound')}
              </li>
            )}
            {users.loading && !users.data && (
              <li className="py-6 flex justify-center">
                <Loader2 className="size-4 animate-spin" />
              </li>
            )}
          </ul>
        </DialogContent>
      </Dialog>

      {/* unbind confirm */}
      <ConfirmAction
        open={!!unbind}
        onOpenChange={(o) => !o && setUnbind(null)}
        destructive
        askReason
        reasonRequired
        title={t('MG.station.confirmUnbind', { email: unbind?.email || '' })}
        description={
          unbind?.role === 'owner' ? t('MG.station.unbindOwnerHint') : t('MG.binds.removeHint')
        }
        run={async (reason) => {
          await mgCall('binds/force_unbind', { sn, uid: unbind!.uid, reason });
          reload();
        }}
      />

      {/* change configuration dialog */}
      <Dialog open={!!edit} onOpenChange={(o) => !sending && !o && setEdit(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('MG.station.cfgSendTitle')}</DialogTitle>
            <DialogDescription>{t('MG.station.cfgSendHint')}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-sm">
              {t('MG.station.cfgKey')}
              <Input
                value={edit?.key ?? ''}
                onChange={(e) => setEdit((x) => x && { ...x, key: e.target.value })}
                readOnly={edit?.fixedKey}
                list="mg-ocpp16-keys"
                maxLength={50}
                placeholder="HeartbeatInterval"
                className="font-mono"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              {t('MG.station.cfgValue')}
              <Input
                value={edit?.value ?? ''}
                onChange={(e) => setEdit((x) => x && { ...x, value: e.target.value })}
                maxLength={500}
                className="font-mono"
                autoFocus
              />
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEdit(null)} disabled={sending}>
              {t('MG.common.cancel')}
            </Button>
            <Button onClick={sendChange} disabled={sending || !online || !edit?.key.trim()}>
              {sending && <Loader2 className="size-4 animate-spin" />}
              {t('MG.station.cfgSendConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* delete dialog */}
      <Dialog open={delOpen} onOpenChange={(o) => !deleting && setDelOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('MG.station.deleteTitle', { sn })}</DialogTitle>
            <DialogDescription>{t('MG.station.deleteWarning')}</DialogDescription>
          </DialogHeader>
          {online && <p className="text-sm text-destructive">{t('MG.station.deleteOnline')}</p>}
          <label className="flex flex-col gap-1 text-sm">
            {t('MG.station.deleteType', { sn })}
            <Input
              value={delText}
              onChange={(e) => setDelText(e.target.value)}
              className="font-mono"
              autoComplete="off"
            />
          </label>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDelOpen(false)} disabled={deleting}>
              {t('MG.common.cancel')}
            </Button>
            <Button
              variant="destructive"
              onClick={purge}
              disabled={deleting || delText.trim() !== sn}
            >
              {deleting && <Loader2 className="size-4 animate-spin" />}
              {t('MG.station.deleteConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
