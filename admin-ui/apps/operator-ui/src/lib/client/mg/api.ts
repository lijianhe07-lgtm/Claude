'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export class MgError extends Error {
  code: string;
  constructor(message: string) {
    super(message);
    this.code = message;
  }
}

/** Call a ChargeMAX admin endpoint through the server-side proxy (/api/mg/<name>). */
export async function mgCall<T = any>(name: string, body: unknown = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/mg/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new MgError('unreachable');
  }
  const data = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
  if (!res.ok || data?.error) throw new MgError(String(data?.error || `HTTP ${res.status}`));
  return data.data as T;
}

/** Load data from an endpoint; reloads when `body` changes (compared as JSON) or reload() is called. */
export function useMg<T = any>(name: string | null, body: unknown = {}) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!!name);
  const [tick, setTick] = useState(0);
  const key = JSON.stringify(body);
  const seq = useRef(0);

  useEffect(() => {
    if (!name) return;
    const my = ++seq.current;
    setLoading(true);
    mgCall<T>(name, JSON.parse(key))
      .then((d) => {
        if (my !== seq.current) return;
        setData(d);
        setError(null);
      })
      .catch((e: MgError) => {
        if (my === seq.current) setError(e.message);
      })
      .finally(() => {
        if (my === seq.current) setLoading(false);
      });
  }, [name, key, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, reload };
}

export const fmtTime = (iso?: string | null) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(+d)) return '—';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

export function downloadCsv(
  filename: string,
  header: string[],
  rows: (string | number | null)[][],
) {
  const esc = (v: string | number | null) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // stop spreadsheet formula injection
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = '﻿' + [header, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
