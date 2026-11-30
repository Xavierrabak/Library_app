"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

const money = (n: unknown) => `$${Number(n).toFixed(2)}`;

// Turns an API result into a short message for the patron.
function describe(action: string, res: any): { ok: boolean; text: string } {
  if (!res || res.success === false) return { ok: false, text: res?.message ?? "Something went wrong" };
  switch (action) {
    case "borrow":
      return { ok: true, text: `Book borrowed.${res.unpaidFineWarning ? ` ${res.unpaidFineWarning}.` : ""}` };
    case "hold":
      return { ok: true, text: `Hold placed (copy ${res.assignedCopyNumber}).` };
    case "renew":
      return { ok: true, text: `Renewed. New due date ${res.newDueDate}.` };
    case "pay":
      return {
        ok: true,
        text: `Paid ${money(res.amountApplied)}. Remaining fines ${money(res.remainingFines)}.${
          Number(res.donation) > 0 ? ` Extra ${money(res.donation)} recorded as a donation.` : ""
        }`,
      };
    default:
      return { ok: true, text: "Done." };
  }
}

const th = "border-b border-slate-200 px-3 py-2 text-left text-sm font-semibold text-slate-700";
const td = "border-b border-slate-100 px-3 py-2 text-sm text-slate-700";
const btn =
  "rounded-full bg-blue-600 px-4 py-1 text-sm font-semibold text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-300";

export default function PatronCirculationPage() {
  const [patron, setPatron] = useState<any>(null);
  const [copies, setCopies] = useState<any[]>([]);
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/circulation/live");
      if (!r.ok) return;
      const data = await r.json();
      setPatron(data.patron);
      setCopies(data.copies ?? []);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(refresh, 0);
    return () => clearTimeout(t);
  }, [refresh]);

  async function act(action: string, extra: Record<string, unknown> = {}) {
    const r = await fetch("/api/circulation/live", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...extra }),
    });
    const data = await r.json();
    setMessage(describe(action, data.result));
    if (action === "pay" && data.result?.success) setAmount("");
    await refresh();
  }

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-12">
      <section className="mx-auto max-w-4xl rounded-2xl bg-white p-8 shadow-xl">
        <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-blue-600">Circulation</p>
        <h1 className="text-3xl font-bold text-slate-800">Borrow, hold and renew</h1>

        {loaded && !patron ? (
          <p className="mt-6 text-slate-600">
            We could not load your account. <Link className="text-blue-600 underline" href="/">Sign in</Link> and try again.
          </p>
        ) : (
          <>
            <p className="mt-2 text-slate-600">
              {patron ? `${patron.name} · unpaid fines ${money(patron.fines)}` : "Loading..."}
            </p>

            {message && (
              <p
                role="status"
                className={`mt-4 rounded-lg px-4 py-3 text-sm ${
                  message.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-700"
                }`}
              >
                {message.text}
              </p>
            )}

            <h2 className="mt-8 text-xl font-semibold text-slate-800">My borrowed books</h2>
            <table className="mt-2 w-full">
              <thead>
                <tr>
                  <th className={th}>Title</th>
                  <th className={th}>Copy</th>
                  <th className={th}>Due</th>
                  <th className={th}></th>
                </tr>
              </thead>
              <tbody>
                {(patron?.loans ?? []).length === 0 ? (
                  <tr><td className={td} colSpan={4}>No borrowed books.</td></tr>
                ) : (
                  patron.loans.map((l: any) => (
                    <tr key={`${l.isbn}-${l.copyNumber}`}>
                      <td className={td}>{l.title}</td>
                      <td className={td}>{l.copyNumber}</td>
                      <td className={td}>{l.dueDate}</td>
                      <td className={td}>
                        <button className={btn} onClick={() => act("renew", { isbn: l.isbn, copyNumber: l.copyNumber })}>
                          Renew
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>

            <h2 className="mt-8 text-xl font-semibold text-slate-800">My holds</h2>
            <table className="mt-2 w-full">
              <thead>
                <tr>
                  <th className={th}>Title</th>
                  <th className={th}>Copy</th>
                  <th className={th}>Placed</th>
                </tr>
              </thead>
              <tbody>
                {(patron?.holds ?? []).length === 0 ? (
                  <tr><td className={td} colSpan={3}>No holds.</td></tr>
                ) : (
                  patron.holds.map((h: any) => (
                    <tr key={`${h.isbn}-${h.copyNumber}`}>
                      <td className={td}>{h.title}</td>
                      <td className={td}>{h.copyNumber}</td>
                      <td className={td}>{h.holdDate}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>

            <h2 className="mt-8 text-xl font-semibold text-slate-800">Pay a fine</h2>
            <div className="mt-2 flex items-center gap-3">
              <input
                aria-label="Payment amount"
                className="w-40 rounded-lg border border-slate-300 px-3 py-2 text-slate-800"
                placeholder="Amount, e.g. 1.80"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
              <button className={btn} onClick={() => act("pay", { amount })}>Pay fine</button>
            </div>

            <h2 className="mt-8 text-xl font-semibold text-slate-800">Books</h2>
            <table className="mt-2 w-full">
              <thead>
                <tr>
                  <th className={th}>Title</th>
                  <th className={th}>Copy</th>
                  <th className={th}>Status</th>
                  <th className={th}></th>
                </tr>
              </thead>
              <tbody>
                {copies.length === 0 ? (
                  <tr><td className={td} colSpan={4}>No books found.</td></tr>
                ) : (
                  copies.map((c: any) => (
                    <tr key={`${c.isbn}-${c.copyNumber}`}>
                      <td className={td}>{c.title}</td>
                      <td className={td}>{c.copyNumber}</td>
                      <td className={td}>{c.status}</td>
                      <td className={`${td} whitespace-nowrap`}>
                        <button
                          className={`${btn} mr-2`}
                          onClick={() => act("borrow", { isbn: c.isbn, copyNumber: c.copyNumber })}
                        >
                          Borrow
                        </button>
                        <button className={btn} onClick={() => act("hold", { isbn: c.isbn, title: c.title })}>
                          Hold
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>

            <Link href="/UserDash" className="mt-8 inline-block text-blue-600 underline">
              Back to menu
            </Link>
          </>
        )}
      </section>
    </main>
  );
}
