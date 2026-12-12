'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslate } from '@refinedev/core';
import qrcode from 'qrcode-generator';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Download,
  ImagePlus,
  Minus,
  QrCode,
  ScanBarcode,
  Square,
  Trash2,
  Type,
} from 'lucide-react';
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
import { mgCall } from '@lib/client/mg/api';
import { useMgErrorText } from '@lib/client/mg/ui';
import { cn } from '@lib/utils/cn';

// ---------- template model (same as mg-app-api tspl.mjs; positions and sizes in mm, origin top-left) ----------
export interface LabelEl {
  type: 'text' | 'barcode' | 'qrcode' | 'line' | 'box' | 'image';
  x: number;
  y: number;
  rot?: number;
  text?: string;
  font?: string;
  size?: number;
  bold?: boolean;
  height?: number;
  narrow?: number;
  human?: boolean;
  cell?: number;
  ecc?: string;
  w?: number;
  h?: number;
  t?: number;
  wd?: number;
  hd?: number;
  data?: string;
  name?: string;
}
export interface LabelTpl {
  width_mm: number;
  height_mm: number;
  gap_mm: number;
  dpi: number;
  density: number;
  speed: number;
  direction: number;
  elements: LabelEl[];
}
export interface LabelDoc {
  id?: string;
  name: string;
  note?: string;
  tpl: LabelTpl;
}
export const BLANK_TPL: LabelTpl = {
  width_mm: 50,
  height_mm: 62,
  gap_mm: 2,
  dpi: 203,
  density: 8,
  speed: 4,
  direction: 0,
  elements: [],
};

/** Printer built-in bitmap fonts: character cell in dots. "0" is the scalable font (size in points). */
const FONT_CELLS: Record<string, [number, number]> = {
  '1': [8, 12],
  '2': [12, 20],
  '3': [16, 24],
  '4': [24, 32],
  '5': [32, 48],
  '6': [14, 19],
  '7': [21, 27],
  '8': [14, 25],
  'TSS24.BF2': [24, 24],
};
const FONTS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', 'TSS24.BF2'];
const dpmOf = (dpi: number) => (dpi === 300 ? 11.81 : 8);
const fill = (s: string, vars: Record<string, string>) =>
  s.replace(/\{([A-Za-z0-9_]{1,32})\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
const round1 = (v: number) => Math.round(v * 10) / 10;

/** Packed 1-bit rows (1 = black) → PNG data URL, for the preview. */
function bitmapUrl(el: LabelEl): string {
  if (typeof document === 'undefined' || !el.data || !el.wd || !el.hd) return '';
  const bin = atob(el.data);
  const wb = Math.ceil(el.wd / 8);
  const c = document.createElement('canvas');
  c.width = el.wd;
  c.height = el.hd;
  const g = c.getContext('2d')!;
  const img = g.createImageData(el.wd, el.hd);
  for (let y = 0; y < el.hd; y++)
    for (let x = 0; x < el.wd; x++)
      if (bin.charCodeAt(y * wb + (x >> 3)) & (0x80 >> (x & 7))) {
        const i = (y * el.wd + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 17;
        img.data[i + 3] = 255;
      }
  g.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}

/** Picture file → monochrome dots at the printer resolution, `widthMm` wide. */
async function rasterize(file: File, widthMm: number, dpi: number) {
  const img = new Image();
  img.src = URL.createObjectURL(file);
  await img.decode();
  const wd = Math.max(8, Math.round(widthMm * dpmOf(dpi)));
  const hd = Math.max(1, Math.round((wd * img.naturalHeight) / img.naturalWidth));
  const c = document.createElement('canvas');
  c.width = wd;
  c.height = hd;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, wd, hd);
  g.drawImage(img, 0, 0, wd, hd);
  URL.revokeObjectURL(img.src);
  const d = g.getImageData(0, 0, wd, hd).data;
  const wb = Math.ceil(wd / 8);
  const out = new Uint8Array(wb * hd);
  for (let y = 0; y < hd; y++)
    for (let x = 0; x < wd; x++) {
      const i = (y * wd + x) * 4;
      if (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114 < 140)
        out[y * wb + (x >> 3)] |= 0x80 >> (x & 7);
    }
  let s = '';
  for (let i = 0; i < out.length; i += 0x8000)
    s += String.fromCharCode(...out.subarray(i, i + 0x8000));
  return { wd, hd, data: btoa(s) };
}

/** Size of an element on paper in mm (for the selection frame); text is estimated. */
function sizeOf(el: LabelEl, dpm: number, vars: Record<string, string>): [number, number] {
  const text = fill(el.text || '', vars);
  if (el.type === 'text') {
    if (el.font === '0' || !el.font) {
      const h = (el.size || 8) * 0.3528;
      return [Math.max(2, text.length * h * 0.5), h];
    }
    const [cw, ch] = FONT_CELLS[el.font] || [8, 12];
    const m = el.size || 1;
    const wide = el.font === 'TSS24.BF2';
    let cells = 0;
    for (const ch2 of text) cells += wide && ch2.charCodeAt(0) < 128 ? 0.5 : 1;
    return [Math.max(1, (cells * cw * m) / dpm), (ch * m) / dpm];
  }
  if (el.type === 'barcode') {
    const digits = /^\d+$/.test(text) && text.length % 2 === 0;
    const modules = ((digits ? text.length / 2 : text.length) + 2) * 11 + 13;
    return [(modules * (el.narrow || 2)) / dpm, (el.height || 8) + (el.human ? 3 : 0)];
  }
  if (el.type === 'qrcode') {
    let n = 21;
    try {
      const q = qrcode(0, (el.ecc || 'M') as 'L' | 'M' | 'Q' | 'H');
      q.addData(text || ' ');
      q.make();
      n = q.getModuleCount();
    } catch {
      /* too long for a QR code: keep the smallest size */
    }
    const s = (n * (el.cell || 4)) / dpm;
    return [s, s];
  }
  if (el.type === 'image') return [(el.wd || 8) / dpm, (el.hd || 8) / dpm];
  return [el.w || 1, el.h || 1];
}

function ElView({ el, dpm, vars }: { el: LabelEl; dpm: number; vars: Record<string, string> }) {
  const text = fill(el.text || '', vars);
  const [w, h] = sizeOf(el, dpm, vars);
  const url = useMemo(
    () => (el.type === 'image' ? bitmapUrl(el) : ''),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [el.type, el.data, el.wd, el.hd],
  );
  if (el.type === 'text') {
    const scalable = el.font === '0' || !el.font;
    return (
      <text
        x={el.x}
        y={el.y + h * (scalable ? 0.8 : 0.85)}
        fontSize={scalable ? h : h * 1.05}
        fontFamily={
          scalable ? "'Arial Narrow','Helvetica Neue',Arial,sans-serif" : "'Courier New',monospace"
        }
        fontWeight={scalable ? 600 : 400}
        textLength={w}
        lengthAdjust="spacingAndGlyphs"
        fill="#111"
      >
        {text}
      </text>
    );
  }
  if (el.type === 'barcode') {
    // Stripes are illustrative; the printer draws the real Code 128. The width and height are exact.
    const mod = (el.narrow || 2) / dpm;
    const bars: React.ReactNode[] = [];
    let seed = 7;
    for (const c of text) seed = (seed * 31 + c.charCodeAt(0)) % 9973;
    for (let i = 0, x = 0; x < w - mod; i++) {
      seed = (seed * 73 + 19) % 9973;
      const bw = mod * (1 + (seed % 3));
      if (i % 2 === 0)
        bars.push(
          <rect key={i} x={el.x + x} y={el.y} width={Math.min(bw, w - x)} height={el.height} />,
        );
      x += bw;
    }
    return (
      <g fill="#111">
        {bars}
        {el.human && (
          <text
            x={el.x + w / 2}
            y={el.y + (el.height || 8) + 2.4}
            fontSize={2.4}
            textAnchor="middle"
            fontFamily="monospace"
          >
            {text}
          </text>
        )}
      </g>
    );
  }
  if (el.type === 'qrcode') {
    const cells: React.ReactNode[] = [];
    try {
      const q = qrcode(0, (el.ecc || 'M') as 'L' | 'M' | 'Q' | 'H');
      q.addData(text || ' ');
      q.make();
      const n = q.getModuleCount();
      const s = w / n;
      for (let r = 0; r < n; r++)
        for (let c = 0; c < n; c++)
          if (q.isDark(r, c))
            cells.push(
              <rect
                key={r * n + c}
                x={el.x + c * s}
                y={el.y + r * s}
                width={s + 0.01}
                height={s + 0.01}
              />,
            );
    } catch {
      cells.push(
        <rect
          key="x"
          x={el.x}
          y={el.y}
          width={w}
          height={h}
          fill="none"
          stroke="#c00"
          strokeWidth={0.2}
        />,
      );
    }
    return <g fill="#111">{cells}</g>;
  }
  if (el.type === 'line') return <rect x={el.x} y={el.y} width={w} height={h} fill="#111" />;
  if (el.type === 'box') {
    const t = el.t || 0.3;
    return (
      <rect
        x={el.x + t / 2}
        y={el.y + t / 2}
        width={Math.max(0.1, w - t)}
        height={Math.max(0.1, h - t)}
        fill="none"
        stroke="#111"
        strokeWidth={t}
      />
    );
  }
  return url ? (
    <image
      href={url}
      x={el.x}
      y={el.y}
      width={w}
      height={h}
      style={{ imageRendering: 'pixelated' }}
    />
  ) : null;
}

function NumField({
  label,
  value,
  onChange,
  step = 0.1,
  min,
  max,
}: {
  label: string;
  value: number | undefined;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
}) {
  return (
    <label className="flex flex-col gap-0.5 text-xs text-muted-foreground">
      {label}
      <Input
        type="number"
        className="h-8 text-sm text-foreground"
        value={value ?? ''}
        step={step}
        min={min}
        max={max}
        onChange={(e) => {
          const v = parseFloat(e.target.value);
          if (Number.isFinite(v)) onChange(v);
        }}
      />
    </label>
  );
}

export function LabelEditor({
  doc,
  sample,
  onClose,
  onSaved,
  canWrite,
}: {
  doc: LabelDoc;
  sample: Record<string, string>;
  onClose: () => void;
  onSaved: () => void;
  canWrite: boolean;
}) {
  const t = useTranslate();
  const errText = useMgErrorText();
  const [name, setName] = useState(doc.name);
  const [tpl, setTpl] = useState<LabelTpl>(doc.tpl);
  const [sel, setSel] = useState<number | null>(null);
  const [vars, setVars] = useState<Record<string, string>>(sample);
  const [tspl, setTspl] = useState<{ text: string; tspl_b64: string; bytes: number } | null>(null);
  const [tsplErr, setTsplErr] = useState<string | null>(null);
  const [imgWidth, setImgWidth] = useState(12);
  const [busy, setBusy] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const drag = useRef<null | { i: number; dx: number; dy: number }>(null);
  const dpm = dpmOf(tpl.dpi);
  const els = tpl.elements;
  const cur = sel != null ? els[sel] : null;

  const setEl = (i: number, p: Partial<LabelEl>) =>
    setTpl((s) => ({ ...s, elements: s.elements.map((e, k) => (k === i ? { ...e, ...p } : e)) }));
  const add = (e: LabelEl) => {
    setTpl((s) => ({ ...s, elements: [...s.elements, e] }));
    setSel(els.length);
  };
  const remove = (i: number) => {
    setTpl((s) => ({ ...s, elements: s.elements.filter((_, k) => k !== i) }));
    setSel(null);
  };
  const reorder = (i: number, d: number) => {
    const a = els.slice();
    [a[i], a[i + d]] = [a[i + d], a[i]];
    setTpl({ ...tpl, elements: a });
    setSel(i + d);
  };

  // The printer commands come from the backend (the same code the flashing tool gets them from).
  const key = JSON.stringify([tpl, vars]);
  useEffect(() => {
    const id = setTimeout(() => {
      mgCall('factory/label_render', { tpl, vars })
        .then((r) => {
          setTspl(r);
          setTsplErr(null);
        })
        .catch((e) => setTsplErr(String(e?.message || e)));
    }, 400);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const toMm = (e: React.PointerEvent) => {
    const r = svgRef.current!.getBoundingClientRect();
    return [
      ((e.clientX - r.left) / r.width) * tpl.width_mm,
      ((e.clientY - r.top) / r.height) * tpl.height_mm,
    ];
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const [mx, my] = toMm(e);
    setEl(drag.current.i, { x: round1(mx - drag.current.dx), y: round1(my - drag.current.dy) });
  };

  const save = async () => {
    setBusy(true);
    try {
      await mgCall('factory/label_save', { id: doc.id, name: name.trim(), note: doc.note, tpl });
      toast.success(t('MG.common.done'));
      onSaved();
    } catch (e: any) {
      toast.error(errText(String(e?.message || e)));
    } finally {
      setBusy(false);
    }
  };
  const download = () => {
    if (!tspl) return;
    const bin = atob(tspl.tspl_b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name.trim() || 'label'}.prn`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const scale = Math.min(520 / tpl.height_mm, 420 / tpl.width_mm);
  const TYPE_ICON = {
    text: Type,
    barcode: ScanBarcode,
    qrcode: QrCode,
    line: Minus,
    box: Square,
    image: ImagePlus,
  };
  const elTitle = (e: LabelEl) =>
    e.type === 'image' ? e.name || t('MG.label.el.image') : e.text || t(`MG.label.el.${e.type}`);

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-[1240px] max-h-[94vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{doc.id ? t('MG.label.editTitle') : t('MG.label.create')}</DialogTitle>
          <DialogDescription>{t('MG.label.editorHint')}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px_300px]">
          {/* ---------- canvas ---------- */}
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['text', { type: 'text', x: 3, y: 3, font: '0', size: 8, rot: 0, text: 'Text' }],
                  [
                    'barcode',
                    {
                      type: 'barcode',
                      x: 3,
                      y: 10,
                      height: 8,
                      narrow: 2,
                      human: false,
                      rot: 0,
                      text: '{sn}',
                    },
                  ],
                  [
                    'qrcode',
                    { type: 'qrcode', x: 3, y: 20, cell: 4, ecc: 'M', rot: 0, text: '{sn}' },
                  ],
                  ['line', { type: 'line', x: 3, y: 34, w: 30, h: 0.3 }],
                  ['box', { type: 'box', x: 3, y: 36, w: 20, h: 10, t: 0.3 }],
                ] as [keyof typeof TYPE_ICON, LabelEl][]
              ).map(([k, e]) => {
                const Icon = TYPE_ICON[k];
                return (
                  <Button key={k} size="sm" variant="outline" onClick={() => add(e)}>
                    <Icon className="size-4" /> {t(`MG.label.el.${k}`)}
                  </Button>
                );
              })}
              <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
                <ImagePlus className="size-4" /> {t('MG.label.el.image')}
              </Button>
              <label className="flex items-center gap-1 text-xs text-muted-foreground">
                {t('MG.label.imgWidth')}
                <Input
                  type="number"
                  className="h-8 w-16"
                  min={2}
                  max={tpl.width_mm}
                  value={imgWidth}
                  onChange={(e) => setImgWidth(parseFloat(e.target.value) || 12)}
                />
              </label>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/bmp"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  try {
                    const r = await rasterize(f, Math.min(imgWidth, tpl.width_mm), tpl.dpi);
                    add({ type: 'image', x: 2, y: 2, name: f.name.slice(0, 60), ...r });
                  } catch {
                    toast.error(t('MG.label.imgFailed'));
                  }
                }}
              />
            </div>
            <div className="flex justify-center overflow-auto rounded-md border border-border bg-muted/40 p-4">
              <svg
                ref={svgRef}
                width={tpl.width_mm * scale}
                height={tpl.height_mm * scale}
                viewBox={`0 0 ${tpl.width_mm} ${tpl.height_mm}`}
                className="touch-none select-none rounded-sm bg-white shadow"
                onPointerMove={onMove}
                onPointerUp={() => (drag.current = null)}
                onPointerLeave={() => (drag.current = null)}
                onPointerDown={() => setSel(null)}
              >
                {els.map((e, i) => {
                  const [w, h] = sizeOf(e, dpm, vars);
                  return (
                    <g
                      key={i}
                      transform={e.rot ? `rotate(${e.rot} ${e.x} ${e.y})` : undefined}
                      className="cursor-move"
                      onPointerDown={(ev) => {
                        ev.stopPropagation();
                        const [mx, my] = toMm(ev);
                        drag.current = { i, dx: mx - e.x, dy: my - e.y };
                        setSel(i);
                      }}
                    >
                      <ElView el={e} dpm={dpm} vars={vars} />
                      <rect
                        x={e.x - 0.3}
                        y={e.y - 0.3}
                        width={w + 0.6}
                        height={h + 0.6}
                        fill="transparent"
                        stroke={sel === i ? '#2563eb' : 'none'}
                        strokeWidth={0.2}
                        strokeDasharray="0.8 0.5"
                      />
                    </g>
                  );
                })}
              </svg>
            </div>
            <p className="text-xs text-muted-foreground">{t('MG.label.previewHint')}</p>
          </div>

          {/* ---------- paper + elements + properties ---------- */}
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-0.5 text-xs text-muted-foreground">
              {t('MG.label.name')}
              <Input
                className="h-8 text-sm text-foreground"
                value={name}
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <div className="grid grid-cols-3 gap-2">
              <NumField
                label={t('MG.label.width')}
                value={tpl.width_mm}
                min={10}
                max={120}
                onChange={(v) => setTpl({ ...tpl, width_mm: v })}
              />
              <NumField
                label={t('MG.label.height')}
                value={tpl.height_mm}
                min={10}
                max={300}
                onChange={(v) => setTpl({ ...tpl, height_mm: v })}
              />
              <NumField
                label={t('MG.label.gap')}
                value={tpl.gap_mm}
                min={0}
                max={20}
                onChange={(v) => setTpl({ ...tpl, gap_mm: v })}
              />
              <label className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                {t('MG.label.dpi')}
                <Select value={String(tpl.dpi)} onValueChange={(v) => setTpl({ ...tpl, dpi: +v })}>
                  <SelectTrigger className="h-8 w-full text-foreground">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="203">203 dpi</SelectItem>
                    <SelectItem value="300">300 dpi</SelectItem>
                  </SelectContent>
                </Select>
              </label>
              <NumField
                label={t('MG.label.density')}
                value={tpl.density}
                step={1}
                min={0}
                max={15}
                onChange={(v) => setTpl({ ...tpl, density: v })}
              />
              <NumField
                label={t('MG.label.speed')}
                value={tpl.speed}
                step={1}
                min={1}
                max={12}
                onChange={(v) => setTpl({ ...tpl, speed: v })}
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={tpl.direction === 1}
                onCheckedChange={(v) => setTpl({ ...tpl, direction: v ? 1 : 0 })}
              />
              {t('MG.label.flip')}
            </label>

            <div className="text-xs text-muted-foreground">{t('MG.label.elements')}</div>
            <ul className="max-h-56 overflow-y-auto rounded-md border border-border text-sm">
              {els.map((e, i) => {
                const Icon = TYPE_ICON[e.type];
                return (
                  <li
                    key={i}
                    className={cn(
                      'flex cursor-pointer items-center gap-2 border-b border-border px-2 py-1 last:border-b-0',
                      sel === i && 'bg-accent text-accent-foreground',
                    )}
                    onClick={() => setSel(i)}
                  >
                    <Icon className="size-3.5 shrink-0" />
                    <span className="flex-1 truncate">{elTitle(e)}</span>
                  </li>
                );
              })}
              {!els.length && (
                <li className="px-2 py-3 text-center text-muted-foreground">
                  {t('MG.label.noElements')}
                </li>
              )}
            </ul>

            {cur && sel != null && (
              <div className="flex flex-col gap-2 rounded-md border border-border p-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">{t(`MG.label.el.${cur.type}`)}</span>
                  <span className="flex gap-0.5">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      disabled={sel === 0}
                      onClick={() => reorder(sel, -1)}
                      title={t('MG.factory.profile.moveUp')}
                    >
                      <ArrowUp className="size-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      disabled={sel === els.length - 1}
                      onClick={() => reorder(sel, 1)}
                      title={t('MG.factory.profile.moveDown')}
                    >
                      <ArrowDown className="size-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      onClick={() => remove(sel)}
                      title={t('MG.common.delete')}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </span>
                </div>
                {['text', 'barcode', 'qrcode'].includes(cur.type) && (
                  <label className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                    {t('MG.label.content')}
                    <Input
                      className="h-8 font-mono text-sm text-foreground"
                      value={cur.text || ''}
                      maxLength={200}
                      onChange={(e) => setEl(sel, { text: e.target.value })}
                    />
                  </label>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <NumField label="X (mm)" value={cur.x} onChange={(v) => setEl(sel, { x: v })} />
                  <NumField label="Y (mm)" value={cur.y} onChange={(v) => setEl(sel, { y: v })} />
                  {cur.type === 'text' && (
                    <>
                      <label className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                        {t('MG.label.font')}
                        <Select
                          value={cur.font || '0'}
                          onValueChange={(v) => setEl(sel, { font: v, size: v === '0' ? 8 : 1 })}
                        >
                          <SelectTrigger className="h-8 w-full text-foreground">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {FONTS.map((f) => (
                              <SelectItem key={f} value={f}>
                                {f === '0'
                                  ? t('MG.label.fontScalable')
                                  : f === 'TSS24.BF2'
                                    ? t('MG.label.fontChinese')
                                    : t('MG.label.fontBitmap', {
                                        n: f,
                                        s: FONT_CELLS[f].join('×'),
                                      })}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </label>
                      <NumField
                        label={
                          cur.font === '0' || !cur.font
                            ? t('MG.label.sizePt')
                            : t('MG.label.sizeMul')
                        }
                        value={cur.size}
                        step={1}
                        min={1}
                        max={72}
                        onChange={(v) => setEl(sel, { size: v })}
                      />
                    </>
                  )}
                  {cur.type === 'barcode' && (
                    <>
                      <NumField
                        label={t('MG.label.barHeight')}
                        value={cur.height}
                        min={2}
                        onChange={(v) => setEl(sel, { height: v })}
                      />
                      <NumField
                        label={t('MG.label.narrow')}
                        value={cur.narrow}
                        step={1}
                        min={1}
                        max={10}
                        onChange={(v) => setEl(sel, { narrow: v })}
                      />
                    </>
                  )}
                  {cur.type === 'qrcode' && (
                    <>
                      <NumField
                        label={t('MG.label.cell')}
                        value={cur.cell}
                        step={1}
                        min={1}
                        max={10}
                        onChange={(v) => setEl(sel, { cell: v })}
                      />
                      <label className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                        {t('MG.label.ecc')}
                        <Select
                          value={cur.ecc || 'M'}
                          onValueChange={(v) => setEl(sel, { ecc: v })}
                        >
                          <SelectTrigger className="h-8 w-full text-foreground">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {['L', 'M', 'Q', 'H'].map((x) => (
                              <SelectItem key={x} value={x}>
                                {x}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </label>
                    </>
                  )}
                  {(cur.type === 'line' || cur.type === 'box') && (
                    <>
                      <NumField
                        label={t('MG.label.w')}
                        value={cur.w}
                        min={0.1}
                        onChange={(v) => setEl(sel, { w: v })}
                      />
                      <NumField
                        label={t('MG.label.h')}
                        value={cur.h}
                        min={0.1}
                        onChange={(v) => setEl(sel, { h: v })}
                      />
                    </>
                  )}
                  {cur.type === 'box' && (
                    <NumField
                      label={t('MG.label.thickness')}
                      value={cur.t}
                      min={0.1}
                      onChange={(v) => setEl(sel, { t: v })}
                    />
                  )}
                  {['text', 'barcode', 'qrcode'].includes(cur.type) && (
                    <label className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                      {t('MG.label.rotation')}
                      <Select
                        value={String(cur.rot || 0)}
                        onValueChange={(v) => setEl(sel, { rot: +v })}
                      >
                        <SelectTrigger className="h-8 w-full text-foreground">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {[0, 90, 180, 270].map((x) => (
                            <SelectItem key={x} value={String(x)}>
                              {x}°
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </label>
                  )}
                </div>
                {cur.type === 'barcode' && (
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={!!cur.human}
                      onCheckedChange={(v) => setEl(sel, { human: !!v })}
                    />
                    {t('MG.label.human')}
                  </label>
                )}
                {cur.type === 'image' && (
                  <p className="text-xs text-muted-foreground">
                    {t('MG.label.imgInfo', {
                      w: round1((cur.wd || 0) / dpm),
                      h: round1((cur.hd || 0) / dpm),
                    })}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* ---------- sample data + printer commands ---------- */}
          <div className="flex flex-col gap-2">
            <div className="text-xs text-muted-foreground">{t('MG.label.sample')}</div>
            <div className="grid max-h-56 grid-cols-[92px_1fr] items-center gap-x-2 gap-y-1 overflow-y-auto pr-1">
              {Object.keys(vars).map((k) => (
                <React.Fragment key={k}>
                  <span className="truncate font-mono text-xs">{`{${k}}`}</span>
                  <Input
                    className="h-7 text-xs"
                    value={vars[k]}
                    onChange={(e) => setVars({ ...vars, [k]: e.target.value })}
                  />
                </React.Fragment>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">{t('MG.label.sampleHint')}</p>
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">
                TSPL{tspl ? ` · ${tspl.bytes} B` : ''}
              </span>
              <span className="flex gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!tspl}
                  onClick={() => {
                    navigator.clipboard?.writeText(tspl?.text || '');
                    toast.success(t('MG.label.copied'));
                  }}
                >
                  <Copy className="size-3.5" /> {t('MG.label.copy')}
                </Button>
                <Button size="sm" variant="ghost" disabled={!tspl} onClick={download}>
                  <Download className="size-3.5" /> .prn
                </Button>
              </span>
            </div>
            <Textarea
              readOnly
              spellCheck={false}
              className="h-64 font-mono text-[11px] leading-4"
              value={tsplErr ? errText(tsplErr) : tspl?.text || ''}
            />
            <p className="text-xs text-muted-foreground">{t('MG.label.tsplHint')}</p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            {t('MG.common.cancel')}
          </Button>
          {canWrite && (
            <Button disabled={busy || !name.trim()} onClick={save}>
              {t('MG.common.save')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
