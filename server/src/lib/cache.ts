import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from "node:fs";
import { dirname } from "node:path";

interface Entry { data: unknown; updatedAt: number; source: string; error?: string; expiresAt?: number }

/**
 * One in-memory store for every layer. Providers write here on a schedule;
 * HTTP routes only read. This is why load stays flat however many users come:
 * 10 visitors or 100,000 visitors read the same entry.
 *
 * The store is snapshotted to disk so a restart serves warm data immediately.
 */
export class Cache {
  private map = new Map<string, Entry>();
  private inflight = new Map<string, Promise<unknown>>();

  constructor(private snapshotPath?: string) {}

  set(key: string, data: unknown, source: string, ttlMs?: number) {
    this.map.set(key, { data, updatedAt: Date.now(), source, expiresAt: ttlMs ? Date.now() + ttlMs : undefined });
  }

  /** Rewrite stored data in place, keeping its timestamp (used to migrate a restored snapshot). */
  patch(key: string, fn: (data: unknown) => unknown) {
    const e = this.map.get(key);
    if (e && e.data != null) e.data = fn(e.data);
  }

  setError(key: string, source: string, error: string) {
    const prev = this.map.get(key);
    // Keep serving the last good data; just record the error.
    this.map.set(key, { data: prev?.data ?? null, updatedAt: prev?.updatedAt ?? 0, source, error });
  }

  get<T>(key: string): { data: T | null; updatedAt: number | null; source: string; error?: string } {
    const e = this.map.get(key);
    if (!e) return { data: null, updatedAt: null, source: "none" };
    return { data: e.data as T, updatedAt: e.updatedAt || null, source: e.source, error: e.error };
  }

  /**
   * On-demand data (charts): return the cached value while fresh, otherwise
   * fetch once even if many requests arrive at the same moment. The loader
   * reports which source actually answered (primary or fallback).
   */
  async remember<T>(key: string, ttlMs: number, loader: () => Promise<{ data: T; source: string; ttlMs?: number }>): Promise<{ data: T; source: string }> {
    const e = this.map.get(key);
    if (e && e.expiresAt && e.expiresAt > Date.now() && e.data != null) return { data: e.data as T, source: e.source };
    const running = this.inflight.get(key);
    if (running) return running as Promise<{ data: T; source: string }>;
    const p = loader()
      .then((r) => { this.set(key, r.data, r.source, r.ttlMs ?? ttlMs); return { data: r.data, source: r.source }; })
      .catch((err) => {
        if (e?.data == null) throw err;
        // Serve stale and wait a minute before asking the failing source again,
        // so an outage does not turn every request into an upstream call.
        this.map.set(key, { ...e, expiresAt: Date.now() + Math.min(ttlMs, 60_000) });
        return { data: e.data as T, source: e.source };
      })
      .finally(() => this.inflight.delete(key));
    this.inflight.set(key, p);
    return p;
  }

  keys() { return [...this.map.keys()]; }

  status() {
    return [...this.map.entries()].map(([k, e]) => ({
      key: k, source: e.source, updatedAt: e.updatedAt ? new Date(e.updatedAt).toISOString() : null,
      ageSec: e.updatedAt ? Math.round((Date.now() - e.updatedAt) / 1000) : null, error: e.error ?? null,
    }));
  }

  saveSnapshot() {
    if (!this.snapshotPath) return;
    const obj: Record<string, Entry> = {};
    for (const [k, v] of this.map) if (!v.expiresAt) obj[k] = v; // only scheduled layers
    mkdirSync(dirname(this.snapshotPath), { recursive: true });
    const tmp = this.snapshotPath + ".tmp";
    writeFileSync(tmp, JSON.stringify(obj));
    renameSync(tmp, this.snapshotPath);
  }

  loadSnapshot() {
    if (!this.snapshotPath || !existsSync(this.snapshotPath)) return 0;
    try {
      const obj = JSON.parse(readFileSync(this.snapshotPath, "utf8")) as Record<string, Entry>;
      for (const [k, v] of Object.entries(obj)) this.map.set(k, v);
      return Object.keys(obj).length;
    } catch { return 0; }
  }
}
