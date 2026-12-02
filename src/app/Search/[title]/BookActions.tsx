"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

// Borrow / Place on hold buttons for the book page.
// Looks the book up in the library database by title, then calls the circulation API.
export default function BookActions({ title }: { title: string }) {
  const router = useRouter();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Next.js keeps visited pages mounted, so drop the last message when leaving the page.
  useEffect(() => () => setMessage(null), []);

  async function run(action: "borrow" | "hold") {
    setBusy(true);
    setMessage(null);
    try {
      const r = await fetch(`/api/circulation/live?title=${encodeURIComponent(title)}`);
      if (r.status === 401 || !r.ok) {
        setMessage({ ok: false, text: "Please sign in first." });
        return;
      }
      const data = await r.json();
      const copies: any[] = (data.copies ?? []).filter((c: any) => c.title === title);
      if (copies.length === 0) {
        setMessage({ ok: false, text: "This book is not in the library database yet." });
        return;
      }

      let body: Record<string, unknown>;
      if (action === "borrow") {
        const copy = copies.find((c) => c.status === "onShelf");
        if (!copy) {
          setMessage({ ok: false, text: "No copy is on the shelf right now. Try placing a hold." });
          return;
        }
        body = { action: "borrow", isbn: copy.isbn, copyNumber: copy.copyNumber };
      } else {
        body = { action: "hold", isbn: copies[0].isbn, title };
      }

      const res = await fetch("/api/circulation/live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const out = (await res.json()).result;
      if (!out || out.success === false) {
        setMessage({ ok: false, text: out?.message ?? "Something went wrong." });
      } else if (action === "borrow") {
        setMessage({ ok: true, text: "Book borrowed." });
      } else {
        setMessage({ ok: true, text: `Hold placed (copy ${out.assignedCopyNumber}).` });
      }
      // Re-read the status badges (On shelf / Checked out / On hold) from the server; a refused
      // request can also mean the page's numbers were out of date.
      router.refresh();
    } catch {
      setMessage({ ok: false, text: "Something went wrong." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => run("borrow")}
          className="rounded-full bg-blue-600 px-6 py-3 font-semibold text-white transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-300 disabled:opacity-60"
        >
          Borrow book
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => run("hold")}
          className="rounded-full border-2 border-blue-600 px-6 py-3 font-semibold text-blue-700 transition hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-blue-300 disabled:opacity-60"
        >
          Place on hold
        </button>
      </div>
      {message && (
        <p
          role="status"
          className={`mt-4 rounded-lg px-4 py-3 text-sm ${
            message.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"
          }`}
        >
          {message.text}
        </p>
      )}
    </>
  );
}
