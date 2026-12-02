import { listActiveLoans } from "@/lib/loans";
import { getActorLoginId } from "@/lib/auth";
import { errorResponse } from "@/lib/errors";

export async function GET(request: Request) {
  try {
    const q = new URL(request.url).searchParams.get("q") ?? "";
    const loans = await listActiveLoans(await getActorLoginId(request), q);
    return Response.json({ ok: true, loans });
  } catch (err) {
    return errorResponse(err);
  }
}
