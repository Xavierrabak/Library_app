import { removeCopy, searchBooksAndCopies, searchCopies } from "@/lib/inventory";
import { getActorLoginId, requireLibrarian } from "@/lib/auth";
import { errorResponse } from "@/lib/errors";

export async function GET(request: Request) {
  try {
    await requireLibrarian(await getActorLoginId(request));
    const params = new URL(request.url).searchParams;
    const q = params.get("q") ?? "";
    // all=1 also lists books that have no copies (used by Move a Book).
    if (params.get("all") === "1") {
      const { results, truncated } = await searchBooksAndCopies(q);
      return Response.json({ ok: true, copies: results, truncated });
    }
    return Response.json({ ok: true, copies: await searchCopies(q) });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const result = await removeCopy(await getActorLoginId(request), body);
    return Response.json({ ok: true, ...result });
  } catch (err) {
    return errorResponse(err);
  }
}
