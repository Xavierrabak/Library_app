import { createShelf, listShelves } from "@/lib/inventory";
import { getActorLoginId, requireLibrarian } from "@/lib/auth";
import { errorResponse } from "@/lib/errors";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const shelf = await createShelf(await getActorLoginId(request), body);
    return Response.json({ ok: true, shelf }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function GET(request: Request) {
  try {
    await requireLibrarian(await getActorLoginId(request));
    return Response.json({ ok: true, shelves: await listShelves() });
  } catch (err) {
    return errorResponse(err);
  }
}
