import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

/**
 * Every image CalScan shows is served from our own domain (/img/<slug>.webp),
 * never hot-linked from another site. The first request downloads the original
 * once, resizes it to a small WebP and keeps it on disk; after that it is a file
 * read, and Cloudflare caches it at the edge.
 */
const ALLOWED_HOSTS = /(^|\.)(openfoodfacts\.org|themealdb\.com)$/i;
const SLUG = /^[a-z0-9][a-z0-9-]{0,90}$/;
const SIZE = 480; // px, product photos and recipe photos shown up to 240 px wide

export class ImageStore {
  private sources = new Map<string, string>();
  private inflight = new Map<string, Promise<Buffer | null>>();
  private dirty = false;
  private mapFile: string;

  constructor(private dir: string, private origin: string) {
    mkdirSync(dir, { recursive: true });
    this.mapFile = join(dir, "sources.json");
    try { this.sources = new Map(Object.entries(JSON.parse(readFileSync(this.mapFile, "utf8")))); } catch { /* first start */ }
  }

  /** Our public URL for an outside image, or undefined if we cannot serve it. */
  ref(slug: string, url?: string | null): string | undefined {
    if (!url) return undefined;
    if (url.startsWith(`${this.origin}/img/`)) return url;   // already ours (restored snapshot)
    if (!SLUG.test(slug)) return undefined;
    let host = "";
    try { const u = new URL(url); if (u.protocol !== "https:") return undefined; host = u.hostname; } catch { return undefined; }
    if (!ALLOWED_HOSTS.test(host)) return undefined;
    if (this.sources.get(slug) !== url) { this.sources.set(slug, url); this.dirty = true; }
    return `${this.origin}/img/${slug}.webp`;
  }

  /** Slug for images that have no natural id (category logos). */
  static hashSlug(url: string) { return `x-${createHash("sha1").update(url).digest("hex").slice(0, 12)}`; }

  save() {
    if (!this.dirty) return;
    writeFileSync(this.mapFile + ".tmp", JSON.stringify(Object.fromEntries(this.sources)));
    renameSync(this.mapFile + ".tmp", this.mapFile);
    this.dirty = false;
  }

  async get(slug: string): Promise<Buffer | null> {
    if (!SLUG.test(slug)) return null;
    const file = join(this.dir, `${slug}.webp`);
    if (existsSync(file)) return readFileSync(file);
    const src = this.sources.get(slug);
    if (!src) return null;
    let p = this.inflight.get(slug);
    if (!p) {
      p = (async () => {
        try {
          const r = await fetch(src, { signal: AbortSignal.timeout(10_000), headers: { "user-agent": "CalScan/1.0 (+https://calscanai.app)" } });
          if (!r.ok) return null;
          const buf = Buffer.from(await r.arrayBuffer());
          if (buf.length > 5_000_000) return null;
          const out = await sharp(buf, { animated: false }).resize(SIZE, SIZE, { fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
          writeFileSync(file + ".tmp", out); renameSync(file + ".tmp", file);
          return out;
        } catch { return null; }
        finally { this.inflight.delete(slug); }
      })();
      this.inflight.set(slug, p);
    }
    return p;
  }
}
