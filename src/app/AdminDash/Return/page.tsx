"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

const money = (n: unknown) => `$${Number(n).toFixed(2)}`;

const th = "border-b border-slate-200 px-3 py-2 text-left text-sm font-semibold text-slate-700";
const td = "border-b border-slate-100 px-3 py-2 text-sm text-slate-700";
const btn =
  "rounded-full bg-blue-600 px-4 py-1 text-sm font-semibold text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-300";

export default function ReturnBookPage() {
  const [copies, setCopies] = useState<any[]>([]);
  const [isbn, setIsbn] = useState("");
  const [copyNumber, setCopyNumber] = useState("1");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/circulation/live");
      if (!r.ok) return;
      const data = await r.json();
      setCopies(data.copies ?? []);
    } catch {
      // ignore a failed refresh; the next return refreshes again
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(refresh, 0);
    return () => clearTimeout(t);
  }, [refresh]);

  async function giveBack(bookIsbn: string, copy: string | number) {
    const r = await fetch("/api/circulation/live", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "return", isbn: bookIsbn, copyNumber: copy }),
    });
    const data = await r.json();
    const res = data.result;
    if (!res || res.success === false) {
      setMessage({ ok: false, text: res?.message ?? "Something went wrong" });
    } else {
      setMessage({
        ok: true,
        text: `Returned. Copy is now ${res.status}.${
          Number(res.fine) > 0 ? ` Overdue fine added: ${money(res.fine)}.` : ""
        }`,
      });
    }
    await refresh();
  }

  const onLoan = copies.filter((c) => String(c.status).startsWith("onLoan"));

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-12">
      <section className="mx-auto max-w-3xl rounded-2xl bg-white p-8 shadow-xl">
        <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-blue-600">Librarian Tools</p>
        <h1 className="text-3xl font-bold text-slate-800">Return a book</h1>
        <p className="mt-2 text-slate-600">Enter the ISBN and copy number, or use a Return button below.</p>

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

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <input
            aria-label="ISBN"
            className="w-56 rounded-lg border border-slate-300 px-3 py-2 text-slate-800"
            placeholder="ISBN (13 digits)"
            value={isbn}
            onChange={(e) => setIsbn(e.target.value)}
          />
          <input
            aria-label="Copy number"
            className="w-24 rounded-lg border border-slate-300 px-3 py-2 text-slate-800"
            placeholder="Copy #"
            value={copyNumber}
            onChange={(e) => setCopyNumber(e.target.value)}
          />
          <button className={btn} onClick={() => giveBack(isbn, copyNumber)}>Return book</button>
        </div>

        <h2 className="mt-8 text-xl font-semibold text-slate-800">Books currently on loan</h2>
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
            {onLoan.length === 0 ? (
              <tr><td className={td} colSpan={4}>No books on loan.</td></tr>
            ) : (
              onLoan.map((c) => (
                <tr key={`${c.isbn}-${c.copyNumber}`}>
                  <td className={td}>{c.title}</td>
                  <td className={td}>{c.copyNumber}</td>
                  <td className={td}>{c.status}</td>
                  <td className={td}>
                    <button className={btn} onClick={() => giveBack(c.isbn, c.copyNumber)}>Return</button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        <Link href="/AdminDash" className="mt-8 inline-block text-blue-600 underline">
          Back to dashboard
        </Link>
      </section>
    </main>
  );
}
