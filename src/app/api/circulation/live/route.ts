import { NextResponse } from "next/server";
import { getActorLoginId } from "@/lib/auth";
import * as circ from "@/lib/circulationDb";

// Who is acting: the signed-in user. For local testing only (not production), a typed loginId
// is accepted when nobody is signed in.
async function actor(req: Request, typed: unknown): Promise<string | null> {
  const fromSession = await getActorLoginId(req);
  if (fromSession) return fromSession;
  if (process.env.NODE_ENV !== "production" && typed) return String(typed).trim();
  return null;
}

export async function GET(req: Request) {
  const typed = new URL(req.url).searchParams.get("loginId");
  const title = new URL(req.url).searchParams.get("title") ?? undefined;
  const who = await actor(req, typed);
  return NextResponse.json({
    patron: who ? await circ.getPatronView(who) : null,
    copies: await circ.listCopies(title),
  });
}

export async function POST(req: Request) {
  const b = await req.json();
  const who = await actor(req, b.loginId);
  if (!who) {
    return NextResponse.json({ result: { success: false, message: "Sign in to continue" } });
  }

  // The "pretend date" is for local testing only; in production the server's own date is used.
  const date = process.env.NODE_ENV === "production" ? undefined : b.date;

  let result: circ.CircResult;
  switch (b.action) {
    case "borrow":
      result = await circ.borrowBook(who, b.isbn, b.copyNumber, date);
      break;
    case "renew":
      result = await circ.renewBook(who, b.isbn, b.copyNumber, date);
      break;
    case "hold":
      result = await circ.holdBook(who, b.isbn, b.title, date);
      break;
    case "return":
      result = await circ.returnBook(who, b.isbn, b.copyNumber, date);
      break;
    case "pay":
      result = await circ.payFine(who, b.amount, b.isbn, b.copyNumber);
      break;
    case "balance":
      result = await circ.getFineBalance(who);
      break;
    default:
      result = { success: false, message: "Unknown action" };
  }
  return NextResponse.json({ result, patron: await circ.getPatronView(who) });
}
