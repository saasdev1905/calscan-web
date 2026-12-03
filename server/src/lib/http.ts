/**
 * Small fetch wrapper: one timeout covering headers AND body, one retry on
 * network/5xx/429, and a call counter per host so /v1/health shows how much
 * of each API plan we use.
 */
const counters = new Map<string, { calls: number; errors: number; since: number }>();

export function callStats() {
  return [...counters.entries()].map(([host, c]) => ({
    host, calls: c.calls, errors: c.errors, since: new Date(c.since).toISOString(),
    perDay: Math.round(c.calls / Math.max(1 / 24, (Date.now() - c.since) / 86_400_000)),
  }));
}

function count(url: string, ok: boolean) {
  const host = new URL(url).host;
  const c = counters.get(host) ?? { calls: 0, errors: 0, since: Date.now() };
  c.calls++; if (!ok) c.errors++;
  counters.set(host, c);
}

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

type Init = RequestInit & { timeoutMs?: number };

async function request<T>(url: string, init: Init, read: (r: Response) => Promise<T>): Promise<T> {
  const attempt = async (): Promise<{ status: number; value?: T }> => {
    const signal = AbortSignal.timeout(init.timeoutMs ?? 12_000); // covers the body read too
    try {
      const res = await fetch(url, { ...init, signal, headers: { "user-agent": "CalScan/1.0 (+https://calscanai.app)", ...(init.headers ?? {}) } });
      count(url, res.ok);
      if (!res.ok) { await res.body?.cancel().catch(() => {}); return { status: res.status }; }
      return { status: res.status, value: await read(res) };
    } catch (e) {
      count(url, false);
      throw e;
    }
  };
  let r: { status: number; value?: T };
  try { r = await attempt(); }
  catch { await sleep(800); r = await attempt(); }
  if (r.status === 429 || r.status >= 500) { await sleep(1500); r = await attempt(); }
  if (r.value === undefined) {
    const u = new URL(url);
    throw new HttpError(r.status, `${r.status} from ${u.host}${u.pathname}`);
  }
  return r.value;
}

export const fetchJson = <T>(url: string, init: Init = {}) => request<T>(url, init, (r) => r.json() as Promise<T>);
export const fetchText = (url: string, init: Init = {}) => request<string>(url, init, (r) => r.text());

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
