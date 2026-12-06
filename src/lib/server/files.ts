import "server-only";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { adminBucket } from "@/lib/firebase/admin";
import type { StoredFile } from "@/lib/domain";

/**
 * Private file storage. Files are never public: they are served through /api/files after an
 * ownership/permission check. Driver: Firebase Storage (default) or local disk for development.
 */
export const ALLOWED_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
};
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_FILES = 5;

const driver = () => (process.env.STORAGE_DRIVER ?? "firebase").toLowerCase();
const LOCAL_ROOT = path.join(process.cwd(), "storage");

/** Checks the first bytes, not just the browser-supplied type, so a renamed executable is refused. */
function sniff(buf: Buffer, declared: string) {
  const hex = buf.subarray(0, 8).toString("hex");
  if (declared === "application/pdf") return buf.subarray(0, 5).toString() === "%PDF-";
  if (declared === "image/png") return hex.startsWith("89504e47");
  if (declared === "image/jpeg") return hex.startsWith("ffd8ff");
  if (declared === "image/webp") return buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP";
  if (declared.includes("openxmlformats")) return hex.startsWith("504b0304"); // zip
  if (declared === "application/msword" || declared === "application/vnd.ms-excel") return hex.startsWith("d0cf11e0"); // OLE
  return false;
}

export class FileRejected extends Error {}

export async function saveUpload(file: File, folder: string, uploadedBy?: string): Promise<StoredFile> {
  if (!ALLOWED_TYPES[file.type]) throw new FileRejected(`${file.name}: only PDF, images, Word and Excel files are accepted.`);
  if (file.size > MAX_FILE_BYTES) throw new FileRejected(`${file.name}: files must be 10 MB or smaller.`);
  const buf = Buffer.from(await file.arrayBuffer());
  if (!sniff(buf, file.type)) throw new FileRejected(`${file.name}: the file content doesn't match its type.`);
  const safe = file.name.normalize("NFKD").replace(/[^\w.\- ]+/g, "").slice(-80) || `file.${ALLOWED_TYPES[file.type]}`;
  const p = `${folder}/${crypto.randomUUID()}-${safe}`;
  if (driver() === "local") {
    const abs = path.join(LOCAL_ROOT, p);
    await fs.mkdir(path.dirname(abs), { recursive: true });
    await fs.writeFile(abs, buf);
  } else {
    await adminBucket().file(p).save(buf, { contentType: file.type, resumable: false, metadata: { cacheControl: "private, max-age=0" } });
  }
  return { path: p, name: safe, size: file.size, contentType: file.type, uploadedAt: new Date().toISOString(), uploadedBy };
}

export async function readStored(p: string): Promise<Buffer> {
  if (p.includes("..")) throw new Error("bad path");
  if (driver() === "local") return fs.readFile(path.join(LOCAL_ROOT, p));
  const [buf] = await adminBucket().file(p).download();
  return buf;
}

export async function deleteStored(p: string) {
  if (driver() === "local") return fs.rm(path.join(LOCAL_ROOT, p), { force: true });
  await adminBucket().file(p).delete({ ignoreNotFound: true });
}
