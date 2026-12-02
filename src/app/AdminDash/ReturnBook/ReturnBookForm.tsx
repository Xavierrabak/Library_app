"use client";

import { FormEvent, useEffect, useState } from "react";
import { buttonClass, callApi, inputClass } from "../_components/api";

interface Loan {
  bookId: number;
  copyNumber: number;
  title: string;
  isbn: string | null;
  patronId: string;
  patronName: string;
  dueDate: string | null;
  daysOverdue: number;
}

export function ReturnBookForm() {
  const [query, setQuery] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [loans, setLoans] = useState<Loan[] | null>(null);
  const [error, setError] = useState("");
  const [returning, setReturning] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // Searches as you type; clearing the box lists the loans due soonest again.
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      callApi(`/api/librarian/loans?q=${encodeURIComponent(query)}`, "GET").then((data) => {
        if (cancelled) return;
        if (data.ok) {
          setError("");
          setLoans(data.loans as Loan[]);
        } else {
          setError(data.error ?? "Search failed.");
          setLoans(null);
        }
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, refresh]);

  // A result message goes away on the next click or keypress. The listener is added only after the
  // message appears, so the click that produced it can't dismiss it.
  useEffect(() => {
    if (!notice) return;
    const dismiss = () => setNotice(null);
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", dismiss);
    };
  }, [notice]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRefresh((n) => n + 1);
  }

  async function markReturned(loan: Loan) {
    const key = `${loan.bookId}-${loan.copyNumber}`;
    setReturning(key);
    const data = await callApi("/api/librarian/copies/return", "POST", {
      bookId: loan.bookId,
      copyNumber: loan.copyNumber,
    });
    setReturning(null);
    if (!data.ok) {
      setNotice({ ok: false, text: data.error ?? "Could not return the book." });
      setRefresh((n) => n + 1);
      return;
    }
    const fine = Number(data.fine ?? 0);
    const parts = [`Returned "${loan.title}" (copy #${loan.copyNumber}) from ${loan.patronName}.`];
    if (fine > 0) parts.push(`    A $${fine.toFixed(2)} overdue fine was added.`);
    parts.push(
      data.status === "onHold"
        ? "Another patron is waiting, so the copy is now on hold."
        : "The copy is back on the shelf.",
    );
    setNotice({ ok: true, text: parts.join(" ") });
    setRefresh((n) => n + 1);
  }

  return (
    <div className="mt-6">
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          aria-label="Search checked-out books"
          placeholder="Search by title, ISBN, or patron name or login ID"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className={inputClass}
        />
        <button type="submit" className={buttonClass}>
          Search
        </button>
      </form>
      {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {notice && (
        <p
          className={`mt-3 rounded-lg p-3 text-sm ${notice.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}
        >
          {notice.text}
        </p>
      )}
      {loans && loans.length === 0 && (
        <p className="mt-4 text-sm text-slate-500">No checked-out books found.</p>
      )}
      {loans && loans.length > 0 && (
        <ul className="mt-4 divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200">
          {loans.map((loan) => {
            const key = `${loan.bookId}-${loan.copyNumber}`;
            return (
              <li key={key} className="flex items-center gap-3 px-4 py-3">
                <span className="flex-1">
                  <span className="block font-medium text-slate-800">
                    {loan.title}{" "}
                    <span className="font-normal text-slate-500">
                      · {loan.isbn ? `ISBN ${loan.isbn} · ` : ""}copy #{loan.copyNumber}
                    </span>
                  </span>
                  <span className="block text-sm text-slate-500">
                    {loan.patronName} ({loan.patronId}) · due {loan.dueDate ?? "unknown"}
                  </span>
                </span>
                {loan.daysOverdue > 0 && (
                  <span className="shrink-0 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800">
                    {loan.daysOverdue} day{loan.daysOverdue === 1 ? "" : "s"} overdue
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => void markReturned(loan)}
                  disabled={returning === key}
                  className="shrink-0 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
                >
                  Mark returned
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
