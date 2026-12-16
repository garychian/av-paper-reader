import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { validAnnotation, type Annotation } from "@/lib/annotations";
import { error, existsPaper, safeMutation } from "@/lib/local-documents";

type Context = { params: Promise<{ id: string }> };

async function location(request: Request, context: Context) {
  const { id } = await context.params;
  if (!existsPaper(id)) return null;
  const query = new URL(request.url).searchParams;
  const kind = query.get("kind");
  const fingerprint = query.get("document");
  if ((kind !== "pdf" && kind !== "translation") || !fingerprint || !/^[a-f0-9]{16,128}$/i.test(fingerprint)) return null;
  const root = process.env.APP_DATA_DIR || join(process.cwd(), "data", "local-documents");
  const dir = join(root, id, "annotations");
  return { dir, file: join(dir, `${kind}-${fingerprint.toLowerCase()}.json`) };
}

async function read(file: string): Promise<Annotation[]> {
  try {
    const items: unknown = JSON.parse(await readFile(file, "utf8"));
    if (!Array.isArray(items) || !items.every(validAnnotation)) throw new Error("Invalid annotation store");
    return items;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
}

export async function GET(request: Request, context: Context) {
  const target = await location(request, context);
  if (!target) return error("论文或文档标识无效", 400);
  try {
    return Response.json(await read(target.file), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return error("标注读取失败", 500);
  }
}

async function update(target: { dir: string; file: string }, change: (items: Annotation[]) => Annotation[]) {
  await mkdir(target.dir, { recursive: true });
  const lock = `${target.file}.lock`;
  try { await mkdir(lock); }
  catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST") return error("标注正在保存，请重试", 409);
    throw e;
  }
  const temp = join(target.dir, `.${randomUUID()}.tmp`);
  try {
    const items = change(await read(target.file));
    await writeFile(temp, JSON.stringify(items), { mode: 0o600, flag: "wx" });
    await rename(temp, target.file);
    return Response.json({ ok: true });
  } finally {
    await rm(temp, { force: true });
    await rm(lock, { recursive: true, force: true });
  }
}

export async function PUT(request: Request, context: Context) {
  if (!safeMutation(request)) return error("请求来源不被允许", 403);
  const target = await location(request, context);
  if (!target) return error("论文或文档标识无效", 400);
  if (Number(request.headers.get("content-length")) > 1024 * 1024) return error("标注过大", 413);
  const text = await request.text();
  if (text.length > 1024 * 1024) return error("标注过大", 413);
  let item: unknown;
  try { item = JSON.parse(text); } catch { return error("标注格式无效", 400); }
  if (!validAnnotation(item)) return error("标注格式无效", 400);
  const annotation = item;
  try {
    return await update(target, items => [...items.filter(a => a.id !== annotation.id), annotation]);
  } catch { return error("标注保存失败", 500); }
}

export async function DELETE(request: Request, context: Context) {
  if (!safeMutation(request)) return error("请求来源不被允许", 403);
  const target = await location(request, context);
  const id = new URL(request.url).searchParams.get("annotation");
  if (!target || !id || !/^[a-zA-Z0-9-]{1,80}$/.test(id)) return error("标注标识无效", 400);
  try {
    return await update(target, items => items.filter(item => item.id !== id));
  } catch { return error("标注删除失败", 500); }
}
