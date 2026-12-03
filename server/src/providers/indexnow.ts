/**
 * IndexNow: tells Bing, Yandex and other participating engines about new
 * URLs right away. Off unless INDEXNOW_ENABLED=true and INDEXNOW_KEY is set.
 * The key file is served by the API at /v1/indexnow/<key>.txt, which the
 * site exposes as https://blockdeck.app/api/v1/indexnow/<key>.txt.
 */
export class IndexNow {
  private queue = new Set<string>();
  private sent = new Set<string>();
  constructor(private key: string, private enabled: boolean, private origin: string, private log: { warn: (o: object, m: string) => void }, private fetchImpl: typeof fetch = fetch) {}
  get active() { return this.enabled && /^[a-zA-Z0-9-]{8,128}$/.test(this.key); }
  keyFile(name: string) { return this.key && name === `${this.key}.txt` ? this.key : null; }
  add(paths: string[]) {
    if (!this.active) return;
    for (const p of paths) { const u = `${this.origin}${p}`; if (!this.sent.has(u)) this.queue.add(u); }
  }
  async flush(): Promise<number> {
    if (!this.active || !this.queue.size) return 0;
    const urlList = [...this.queue].slice(0, 1000);
    const host = new URL(this.origin).host;
    try {
      const r = await this.fetchImpl("https://api.indexnow.org/indexnow", {
        method: "POST", headers: { "content-type": "application/json; charset=utf-8" },
        body: JSON.stringify({ host, key: this.key, keyLocation: `${this.origin}/api/v1/indexnow/${this.key}.txt`, urlList }),
        signal: AbortSignal.timeout(20_000),
      });
      if (r.status >= 400) throw new Error(`indexnow ${r.status}`);
      for (const u of urlList) { this.queue.delete(u); this.sent.add(u); }
      if (this.sent.size > 50_000) this.sent.clear();
      return urlList.length;
    } catch (e) { this.log.warn({ err: String(e) }, "indexnow submit failed"); return 0; }
  }
}
