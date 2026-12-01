import { error, existsPaper, status } from "@/lib/local-documents";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!existsPaper(id)) return error("论文不存在", 404);
  return Response.json(await status(id, "translation"), { headers: { "Cache-Control": "no-store" } });
}
