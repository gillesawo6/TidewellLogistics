import "server-only";
import fs from "node:fs/promises";
import path from "node:path";

export type OutgoingEmail = {
  to: string;
  from: string;
  replyTo?: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey: string;
};

/** "sent" = accepted by a real provider; "captured" = written to the local outbox (development only, not delivered). */
export type SendResult = { providerId: string | null; status: "sent" | "captured" };

export interface EmailProvider {
  name: string;
  send(msg: OutgoingEmail): Promise<SendResult>;
}

class ResendProvider implements EmailProvider {
  name = "resend";
  constructor(private key: string) {}
  async send(msg: OutgoingEmail): Promise<SendResult> {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.key}`,
        "Content-Type": "application/json",
        "Idempotency-Key": msg.idempotencyKey.slice(0, 256),
      },
      body: JSON.stringify({ from: msg.from, to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text, reply_to: msg.replyTo }),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) throw new Error(`Resend ${res.status}: ${body.message ?? "request failed"}`);
    return { providerId: body.id ?? null, status: "sent" };
  }
}

class SmtpProvider implements EmailProvider {
  name = "smtp";
  async send(msg: OutgoingEmail): Promise<SendResult> {
    const nodemailer = await import("nodemailer");
    const port = Number(process.env.SMTP_PORT ?? 587);
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
    const info = await transport.sendMail({
      from: msg.from, to: msg.to, replyTo: msg.replyTo, subject: msg.subject, html: msg.html, text: msg.text,
      headers: { "X-Entity-Ref-ID": msg.idempotencyKey },
    });
    return { providerId: info.messageId ?? null, status: "sent" };
  }
}

/** Development transport: writes the rendered message to .mail-outbox/. Nothing leaves the machine. */
class FileProvider implements EmailProvider {
  name = "file";
  async send(msg: OutgoingEmail): Promise<SendResult> {
    if (process.env.NODE_ENV === "production") throw new Error("EMAIL_PROVIDER=file is disabled in production. Configure resend or smtp.");
    const dir = path.join(process.cwd(), ".mail-outbox");
    await fs.mkdir(dir, { recursive: true });
    const name = `${new Date().toISOString().replace(/[:.]/g, "-")}-${msg.to.replace(/[^a-z0-9@.]/gi, "_")}.html`;
    const header = `<!-- To: ${msg.to}\nFrom: ${msg.from}\nSubject: ${msg.subject}\nKey: ${msg.idempotencyKey} -->\n`;
    await fs.writeFile(path.join(dir, name), header + msg.html, "utf8");
    return { providerId: name, status: "captured" };
  }
}

export function getProvider(): EmailProvider {
  const kind = (process.env.EMAIL_PROVIDER ?? "file").toLowerCase();
  if (kind === "resend") {
    if (!process.env.RESEND_API_KEY) throw new Error("RESEND_API_KEY is not set");
    return new ResendProvider(process.env.RESEND_API_KEY);
  }
  if (kind === "smtp") {
    if (!process.env.SMTP_HOST) throw new Error("SMTP_HOST is not set");
    return new SmtpProvider();
  }
  return new FileProvider();
}

export const emailFrom = () => process.env.EMAIL_FROM ?? "Tidewell Logistics <no-reply@tidewell.example>";
