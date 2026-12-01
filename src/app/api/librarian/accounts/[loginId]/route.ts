import { deleteAccount, getAccount, updateAccount } from "@/lib/accounts";
import { getActorLoginId } from "@/lib/auth";
import { errorResponse } from "@/lib/errors";

type Context = { params: Promise<{ loginId: string }> };

export async function GET(request: Request, { params }: Context) {
  try {
    const { loginId } = await params;
    const account = await getAccount(await getActorLoginId(request), decodeURIComponent(loginId));
    return Response.json({ ok: true, account });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { loginId } = await params;
    const body = await request.json().catch(() => ({}));
    const account = await updateAccount(
      await getActorLoginId(request),
      decodeURIComponent(loginId),
      body,
    );
    return Response.json({ ok: true, account });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(request: Request, { params }: Context) {
  try {
    const { loginId } = await params;
    await deleteAccount(await getActorLoginId(request), decodeURIComponent(loginId));
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
