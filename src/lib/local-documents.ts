import { mkdir, open, readFile, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import initSqlJs, { type Database } from "sql.js";
import { getPaper } from "@/lib/papers";

// Each paper's directory is its own durable record; fixed filenames avoid trusting uploads.
const root = process.env.APP_DATA_DIR || join(process.cwd(), "data", "local-documents");
export const MAX_SIZE = 100 * 1024 * 1024;
export type Kind = "pdf" | "translation";
export type StoredType = "pdf" | "text";

export function existsPaper(id: string) { return Boolean(getPaper(id)); }
function dir(id: string) { if (!existsPaper(id)) throw new Error("论文不存在"); return join(root, id); }
function path(id: string, kind: Kind, type: StoredType) { return join(dir(id), `${kind}.${type === "pdf" ? "pdf" : "txt"}`); }

// A filesystem lock also coordinates separate Next.js route bundles or processes.
async function withLock<T>(action: () => Promise<T>): Promise<T> {
  await mkdir(root, { recursive: true });
  const lock = join(root, ".database-lock");
  const deadline = Date.now() + 15000;
  while (true) {
    try { await mkdir(lock); break; }
    catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
      try { if (Date.now() - (await stat(lock)).mtimeMs > 60000) await rm(lock, { recursive: true, force: true }); } catch { /* another request removed it */ }
      if (Date.now() > deadline) throw new Error("数据库正忙，请重试");
      await new Promise(resolve => setTimeout(resolve, 50));
    }
  }
  try { return await action(); } finally { await rm(lock, { recursive: true, force: true }); }
}
async function withDatabase<T>(write: boolean, callback: (db: Database) => T): Promise<T> {
    await mkdir(root, { recursive: true });
    const SQL = await initSqlJs({ locateFile: file => join(process.cwd(), "node_modules", "sql.js", "dist", file) });
    const dbPath = join(root, "documents.sqlite");
    let bytes: Buffer | undefined;
    try { bytes = await readFile(dbPath); } catch (e) { if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e; }
    const db = new SQL.Database(bytes);
    try {
      db.run(`CREATE TABLE IF NOT EXISTS documents (
        paper_id TEXT NOT NULL, kind TEXT NOT NULL, type TEXT NOT NULL,
        updated_at TEXT NOT NULL, PRIMARY KEY (paper_id, kind)
      )`);
      const result = callback(db);
      if (write) {
        const temp = join(root, `.${randomUUID()}.sqlite.tmp`);
        try {
          const handle = await open(temp, "wx", 0o600);
          try { await handle.writeFile(db.export()); } finally { await handle.close(); }
          await rename(temp, dbPath);
        } finally { await rm(temp, { force: true }); }
      }
      return result;
    } finally { db.close(); }
}
export async function status(id: string, kind: Kind): Promise<{ available: boolean; type?: StoredType }> {
  dir(id);
  return withLock(async () => {
  const type = await withDatabase(false, db => {
    const stmt = db.prepare("SELECT type FROM documents WHERE paper_id = ? AND kind = ?");
    try { stmt.bind([id, kind]); return stmt.step() ? stmt.getAsObject().type : undefined; }
    finally { stmt.free(); }
  });
  if (type === "pdf" || type === "text") {
    try { if ((await stat(path(id, kind, type))).isFile()) return { available: true, type }; } catch { /* file removed externally */ }
  }
  return { available: false };
  });
}
export async function readDocument(id: string, kind: Kind) {
  const found = await status(id, kind);
  if (!found.available || !found.type) return null;
  return { bytes: await readFile(path(id, kind, found.type)), type: found.type };
}
export async function saveDocument(id: string, kind: Kind, type: StoredType, bytes: Uint8Array) {
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_SIZE) throw new Error("文件为空或超过 100 MB");
  if (type === "pdf") {
    if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") throw new Error("文件不是有效的 PDF");
  } else {
    try { new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { throw new Error("文本必须是 UTF-8 编码"); }
    if (bytes.includes(0)) throw new Error("文本文件包含无效字符");
  }
  await withLock(async () => {
  await mkdir(dir(id), { recursive: true });
  const temp = join(dir(id), `.${randomUUID()}.tmp`);
  try {
    const handle = await open(temp, "wx", 0o600);
    try { await handle.writeFile(bytes); } finally { await handle.close(); }
    await rename(temp, path(id, kind, type));
    await withDatabase(true, db => {
      db.run(`INSERT INTO documents (paper_id, kind, type, updated_at) VALUES (?, ?, ?, ?)
        ON CONFLICT(paper_id, kind) DO UPDATE SET type = excluded.type, updated_at = excluded.updated_at`,
        [id, kind, type, new Date().toISOString()]);
    });
    if (kind === "translation") await rm(path(id, kind, type === "pdf" ? "text" : "pdf"), { force: true });
  } finally { await rm(temp, { force: true }); }
  });
}
export async function deleteDocument(id: string, kind: Kind) {
  dir(id);
  await withLock(async () => {
  await withDatabase(true, db => db.run("DELETE FROM documents WHERE paper_id = ? AND kind = ?", [id, kind]));
  await Promise.all((["pdf", "text"] as const).map(type => rm(path(id, kind, type), { force: true })));
  });
}
export function sourceUrl(id: string) {
  const paper = getPaper(id);
  return paper?.pdf_url || paper?.official_pdf_url || "";
}
export function safeMutation(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const source = new URL(origin);
    const target = new URL(request.url);
    // Standalone Next may normalize request.url to localhost; Host retains the actual origin.
    return source.protocol === target.protocol && source.host === (request.headers.get("host") || target.host);
  } catch { return false; }
}
export function error(message: string, code = 400) { return Response.json({ error: message }, { status: code }); }
export async function upload(request: Request, id: string, kind: Kind) {
  const length = Number(request.headers.get("content-length"));
  if (length > MAX_SIZE + 1024 * 1024) return error("文件超过 100 MB", 413);
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return error("请选择文件");
  const type: StoredType = kind === "pdf" || file.name.toLowerCase().endsWith(".pdf") || file.type === "application/pdf" ? "pdf" : "text";
  if (kind === "translation" && type === "text" && !file.name.toLowerCase().endsWith(".txt")) return error("请选择 PDF 或 UTF-8 文本文件（.txt）");
  if (file.size > MAX_SIZE) return error("文件超过 100 MB", 413);
  await saveDocument(id, kind, type, new Uint8Array(await file.arrayBuffer()));
  return Response.json({ ok: true, type });
}
export function documentResponse(doc: { bytes: Buffer; type: StoredType }) {
  return new Response(new Uint8Array(doc.bytes), { headers: {
    "Content-Type": doc.type === "pdf" ? "application/pdf" : "text/plain; charset=utf-8",
    "Content-Disposition": "inline", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  } });
}
export async function download(id: string) {
  const url = sourceUrl(id);
  if (!url || !url.startsWith("https://")) throw new Error("这篇论文没有可用的 HTTPS PDF 来源");
  // Do not follow redirects: the dataset determines the destination, not the caller.
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(30000) });
  if (!response.ok || !response.body) throw new Error(`下载失败（${response.status}）`);
  if (Number(response.headers.get("content-length")) > MAX_SIZE) throw new Error("PDF 超过 100 MB");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.byteLength; if (size > MAX_SIZE) { await reader.cancel(); throw new Error("PDF 超过 100 MB"); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  await saveDocument(id, "pdf", "pdf", bytes);
}
