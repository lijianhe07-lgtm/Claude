'use client';

import React, { useMemo, useRef, useState } from 'react';
import { useTranslate } from '@refinedev/core';
import { Layer, type MapLayerMouseEvent, type MapRef, Popup, Source } from 'react-map-gl/maplibre';
import { MapPin, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { AmazonMap } from '@lib/client/components/map/amazon-map';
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
  type MgColumn,
  MgError,
  MgPage,
  MgSearch,
  MgTable,
  OnlineDot,
  ReloadButton,
  Stat,
  useMgErrorText,
} from '@lib/client/mg/ui';

// Approximate install location of a charger (mg-app-api loc.mjs). The position is inferred, never exact:
// manual pin > location the owner shared in the app (about 1 km) > city of the charger's public IP > city of the IP used when binding.
interface Row {
  sn: string;
  model: string;
  app_code: string;
  batch: string;
  online: boolean;
  vendor: string;
  src: 'manual' | 'app' | 'net' | 'bind_ip' | null;
  lat: number | null;
  lon: number | null;
  radius_km: number | null;
  country: string;
  region: string;
  city: string;
  note: string;
  updated: string | null;
}
interface List {
  total: number;
  located: number;
  countries: { country: string; n: number }[];
  rows: Row[];
  ip_db: boolean;
  attribution: { text: string; url: string };
}
const SRC_COLOR: Record<string, string> = {
  manual: '#7c3aed',
  app: '#0d9488',
  net: '#2563eb',
  bind_ip: '#d97706',
};
const place = (r: Row) => [r.city, r.region, r.country].filter(Boolean).join(', ');

export const InstallMap = () => {
  const t = useTranslate();
  const { me } = useMgSession();
  const [q, setQ] = useState('');
  const [country, setCountry] = useState('all');
  const [located, setLocated] = useState('all');
  const [edit, setEdit] = useState<Row | null>(null);
  const [popup, setPopup] = useState<{ lat: number; lon: number; rows: Row[] } | null>(null);
  const map = useRef<MapRef>(null);
  const list = useMg<List>('loc/list', {
    q,
    country: country === 'all' ? undefined : country,
    located: located === 'all' ? undefined : located === 'yes',
  });
  const canWrite = !!me && !me.readonly;
  const rows = useMemo(() => list.data?.rows || [], [list.data]);
  const bySn = useMemo(() => new Map(rows.map((r) => [r.sn, r])), [rows]);
  const geojson = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: rows
        .filter((r) => r.src && r.lat != null && r.lon != null)
        .map((r) => ({
          type: 'Feature' as const,
          properties: { sn: r.sn, src: r.src, wide: (r.radius_km || 0) > 5 },
          geometry: { type: 'Point' as const, coordinates: [r.lon as number, r.lat as number] },
        })),
    }),
    [rows],
  );

  const onMapClick = (e: MapLayerMouseEvent) => {
    const hit = (e.features || [])
      .map((f) => bySn.get(String(f.properties?.sn)))
      .filter(Boolean) as Row[];
    if (!hit.length) return setPopup(null);
    setPopup({ lat: hit[0].lat as number, lon: hit[0].lon as number, rows: hit });
  };
  const focus = (r: Row) => {
    if (r.lat == null || r.lon == null) return;
    map.current?.flyTo({ center: [r.lon, r.lat], zoom: (r.radius_km || 0) > 5 ? 8 : 12 });
    setPopup({ lat: r.lat, lon: r.lon, rows: [r] });
  };

  const columns: MgColumn<Row>[] = [
    { key: 'sn', title: 'SN', render: (r) => <span className="font-mono">{r.sn}</span> },
    { key: 'app', title: 'App', render: (r) => <AppTag code={r.app_code} /> },
    { key: 'model', title: t('MG.sn.model'), render: (r) => r.model || '—' },
    { key: 'online', title: t('MG.common.status'), render: (r) => <OnlineDot online={r.online} /> },
    {
      key: 'place',
      title: t('MG.loc.place'),
      render: (r) =>
        r.src ? (
          <div>
            <div>{place(r) || `${r.lat}, ${r.lon}`}</div>
            {r.note && <div className="text-xs text-muted-foreground">{r.note}</div>}
          </div>
        ) : (
          <span className="text-muted-foreground">{t('MG.loc.unknown')}</span>
        ),
    },
    {
      key: 'src',
      title: t('MG.loc.source'),
      render: (r) =>
        r.src ? (
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block size-2.5 rounded-full"
              style={{ background: SRC_COLOR[r.src] }}
            />
            {t(`MG.loc.src.${r.src}`)}
            <span className="text-xs text-muted-foreground">± {r.radius_km} km</span>
          </span>
        ) : (
          '—'
        ),
    },
    { key: 'updated', title: t('MG.loc.updated'), render: (r) => fmtTime(r.updated) },
    ...(canWrite
      ? [
          {
            key: 'act',
            title: '',
            render: (r: Row) => (
              <Button
                variant="ghost"
                size="icon"
                title={t('MG.loc.pin')}
                aria-label={t('MG.loc.pin')}
                onClick={(e) => {
                  e.stopPropagation();
                  setEdit(r);
                }}
              >
                <MapPin className="size-4" />
              </Button>
            ),
          },
        ]
      : []),
  ];
  const d = list.data;

  return (
    <MgPage
      title={t('MG.loc.title')}
      description={t('MG.loc.description')}
      actions={<ReloadButton onClick={list.reload} loading={list.loading} />}
    >
      <MgError error={list.error} />
      {d && (
        <div className="flex flex-wrap gap-3">
          <Stat label={t('MG.loc.total')} value={d.total} />
          <Stat label={t('MG.loc.located')} value={d.located} />
          {d.countries.slice(0, 6).map((c) => (
            <Stat key={c.country} label={c.country} value={c.n} />
          ))}
        </div>
      )}
      {d && !d.ip_db && <p className="text-sm text-amber-600">{t('MG.loc.noIpDb')}</p>}
      <div className="h-[420px] overflow-hidden rounded-md border">
        <AmazonMap
          ref={map}
          initialViewState={{ latitude: 30, longitude: 10, zoom: 1.3 }}
          interactiveLayerIds={['loc-points']}
          onClick={onMapClick}
        >
          <Source id="loc" type="geojson" data={geojson}>
            {/* City-level guesses are drawn large and faint, pinned or app-shared positions small and solid. */}
            <Layer
              id="loc-points"
              type="circle"
              paint={{
                'circle-radius': ['case', ['get', 'wide'], 14, 7],
                'circle-opacity': ['case', ['get', 'wide'], 0.3, 0.75],
                'circle-stroke-width': 1.5,
                'circle-stroke-color': '#ffffff',
                'circle-color': [
                  'match',
                  ['get', 'src'],
                  'manual',
                  SRC_COLOR.manual,
                  'app',
                  SRC_COLOR.app,
                  'net',
                  SRC_COLOR.net,
                  SRC_COLOR.bind_ip,
                ],
              }}
            />
          </Source>
          {popup && (
            <Popup
              latitude={popup.lat}
              longitude={popup.lon}
              closeOnClick={false}
              onClose={() => setPopup(null)}
              maxWidth="320px"
            >
              <div className="text-sm text-black">
                <div className="font-medium">
                  {place(popup.rows[0]) || `${popup.lat}, ${popup.lon}`}
                </div>
                <div className="mb-1 text-xs text-neutral-500">
                  {t('MG.loc.popupCount', { n: popup.rows.length })}
                </div>
                {popup.rows.slice(0, 8).map((r) => (
                  <div key={r.sn} className="font-mono text-xs">
                    {r.sn} {r.model}
                  </div>
                ))}
                {popup.rows.length > 8 && <div className="text-xs">+{popup.rows.length - 8}</div>}
              </div>
            </Popup>
          )}
        </AmazonMap>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {Object.keys(SRC_COLOR).map((k) => (
          <span key={k} className="inline-flex items-center gap-1.5">
            <span
              className="inline-block size-2.5 rounded-full"
              style={{ background: SRC_COLOR[k] }}
            />
            {t(`MG.loc.src.${k}`)}
          </span>
        ))}
        <span>{t('MG.loc.approx')}</span>
        {d?.attribution && (
          <a className="underline" href={d.attribution.url} target="_blank" rel="noreferrer">
            {d.attribution.text}
          </a>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <MgSearch onSearch={setQ} placeholder={t('MG.loc.search')} className="w-full max-w-sm" />
        <Select value={located} onValueChange={setLocated}>
          <SelectTrigger className="w-40" aria-label={t('MG.loc.located')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('MG.common.all')}</SelectItem>
            <SelectItem value="yes">{t('MG.loc.filterYes')}</SelectItem>
            <SelectItem value="no">{t('MG.loc.filterNo')}</SelectItem>
          </SelectContent>
        </Select>
        {(d?.countries.length || 0) > 0 && (
          <Select value={country} onValueChange={setCountry}>
            <SelectTrigger className="w-32" aria-label={t('MG.loc.country')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('MG.loc.country')}</SelectItem>
              {d!.countries.map((c) => (
                <SelectItem key={c.country} value={c.country}>
                  {c.country} ({c.n})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      <MgTable
        columns={columns}
        rows={d?.rows}
        rowKey={(r) => r.sn}
        loading={list.loading}
        empty={t('MG.loc.empty')}
        onRowClick={focus}
      />
      {edit && <PinDialog row={edit} onClose={() => setEdit(null)} onDone={list.reload} />}
    </MgPage>
  );
};

/** Pin a charger by hand (for example from the customer's delivery address), or remove what is stored for it. */
function PinDialog({
  row,
  onClose,
  onDone,
}: {
  row: Row;
  onClose: () => void;
  onDone: () => void;
}) {
  const t = useTranslate();
  const text = useMgErrorText();
  const manual = row.src === 'manual';
  const [coord, setCoord] = useState(manual ? `${row.lat}, ${row.lon}` : '');
  const [city, setCity] = useState(manual ? row.city : '');
  const [country, setCountry] = useState(manual ? row.country : '');
  const [note, setNote] = useState(manual ? row.note : '');
  const [busy, setBusy] = useState(false);
  // "40.7128, -74.0060" as copied from any map
  const m = coord.trim().match(/^(-?\d+(?:\.\d+)?)\s*[,，\s]\s*(-?\d+(?:\.\d+)?)$/);
  const run = async (fn: string, body: Record<string, unknown>) => {
    setBusy(true);
    try {
      await mgCall(fn, body);
      toast.success(t('MG.common.done'));
      onDone();
      onClose();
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
          <DialogTitle>
            {t('MG.loc.pin')} <span className="font-mono text-base">{row.sn}</span>
          </DialogTitle>
          <DialogDescription>{t('MG.loc.pinHint')}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <Input
            value={coord}
            data-loc-coord
            placeholder={t('MG.loc.coordPh')}
            aria-invalid={!!coord && !m}
            onChange={(e) => setCoord(e.target.value)}
          />
          <div className="grid grid-cols-[1fr_90px] gap-2">
            <Input
              value={city}
              maxLength={80}
              placeholder={t('MG.loc.cityPh')}
              onChange={(e) => setCity(e.target.value)}
            />
            <Input
              value={country}
              maxLength={2}
              placeholder={t('MG.loc.countryPh')}
              onChange={(e) => setCountry(e.target.value.toUpperCase())}
            />
          </div>
          <Input
            value={note}
            maxLength={200}
            placeholder={t('MG.loc.notePh')}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
        <DialogFooter className="sm:justify-between">
          <Button
            variant="outline"
            disabled={busy || !row.src}
            onClick={() => run('loc/clear', { sn: row.sn })}
          >
            <Trash2 className="size-4" />
            {t('MG.loc.clear')}
          </Button>
          <Button
            disabled={busy || !m}
            onClick={() =>
              run('loc/set', { sn: row.sn, lat: +m![1], lon: +m![2], city, country, note })
            }
          >
            {t('MG.common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
