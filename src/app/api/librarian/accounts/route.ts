import { createAccount, searchAccounts } from "@/lib/accounts";
import { getActorLoginId } from "@/lib/auth";
import { errorResponse } from "@/lib/errors";

export async function GET(request: Request) {
  try {
    const q = new URL(request.url).searchParams.get("q") ?? "";
    const accounts = await searchAccounts(await getActorLoginId(request), q);
    return Response.json({ ok: true, accounts });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const account = await createAccount(await getActorLoginId(request), body);
    return Response.json({ ok: true, account }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
