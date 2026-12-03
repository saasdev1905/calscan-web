/**
 * Transactional email (magic sign-in links). Resend when RESEND_API_KEY is set;
 * otherwise the link is written to the log, which is enough for development.
 */
export interface Mailer { send(to: string, subject: string, text: string, html: string): Promise<boolean> }

export function makeMailer(opts: { resendKey: string; from: string; log: { info: (o: any, m?: string) => void; warn: (o: any, m?: string) => void } }): Mailer {
  if (!opts.resendKey) {
    return { async send(to, subject, text) { opts.log.info({ to, subject, text }, "mail (not sent: RESEND_API_KEY empty)"); return false; } };
  }
  return {
    async send(to, subject, text, html) {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST", headers: { authorization: `Bearer ${opts.resendKey}`, "content-type": "application/json" },
        body: JSON.stringify({ from: opts.from, to: [to], subject, text, html }), signal: AbortSignal.timeout(15_000),
      });
      if (!r.ok) { opts.log.warn({ status: r.status, to }, "mail failed"); return false; }
      return true;
    },
  };
}

export function magicLinkMail(link: string) {
  const text = `Sign in to CalScan with this link (valid for 15 minutes):\n\n${link}\n\nIf you did not ask for this, ignore this email.`;
  const html = `<div style="font:15px/1.6 -apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#111;max-width:520px"><p>Sign in to <b>CalScan</b> with the button below. The link works for 15 minutes.</p><p><a href="${link}" style="display:inline-block;background:#012C1C;color:#D0DF43;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:600">Sign in to CalScan</a></p><p style="color:#666;font-size:13px">If you did not ask for this, ignore this email. Link: ${link}</p></div>`;
  return { subject: "Your CalScan sign-in link", text, html };
}
