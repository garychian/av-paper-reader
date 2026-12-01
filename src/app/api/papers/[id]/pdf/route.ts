import { deleteDocument, documentResponse, download, error, existsPaper, readDocument, safeMutation, upload } from "@/lib/local-documents";

type Context = { params: Promise<{ id: string }> };
export async function GET(_request: Request, { params }: Context) {
  const { id } = await params;
  if (!existsPaper(id)) return error("论文不存在", 404);
  const doc = await readDocument(id, "pdf");
  return doc ? documentResponse(doc) : error("尚未保存 PDF", 404);
}
export async function POST(request: Request, { params }: Context) {
  const { id } = await params;
  if (!safeMutation(request)) return error("请求来源不被允许", 403);
  if (!existsPaper(id)) return error("论文不存在", 404);
  try {
    if (request.headers.get("content-type")?.startsWith("multipart/form-data")) return await upload(request, id, "pdf");
    const body = await request.json();
    if (body.action !== "download") return error("不支持的操作");
    await download(id);
    return Response.json({ ok: true });
  } catch (e) { return error(e instanceof Error ? e.message : "保存失败", 400); }
}
export async function DELETE(request: Request, { params }: Context) {
  const { id } = await params;
  if (!safeMutation(request)) return error("请求来源不被允许", 403);
  if (!existsPaper(id)) return error("论文不存在", 404);
  await deleteDocument(id, "pdf");
  return Response.json({ ok: true });
}
