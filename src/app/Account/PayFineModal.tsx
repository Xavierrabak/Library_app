"use client";

import { useEffect, useState } from "react";

const MONEY = /^\d+(\.\d{1,2})?$/;
const money = (n: number) => `$${n.toFixed(2)}`;

export function PayFineModal({
  loan,
  owed,
  onClose,
  onPaid,
}: {
  loan: { isbn: string; copyNumber: number; title: string };
  owed: number;
  onClose: () => void;
  onPaid: (message: string) => void;
}) {
  const [amount, setAmount] = useState(owed.toFixed(2));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [busy, onClose]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const text = amount.trim();
    if (!MONEY.test(text) || Number(text) <= 0) {
      setError("Enter a dollar amount greater than $0, for example 5.00.");
      return;
    }
    if (Number(text) > owed) {
      setError(`You only owe ${money(owed)} on this book.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/circulation/live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "pay",
          amount: text,
          isbn: loan.isbn,
          copyNumber: loan.copyNumber,
        }),
      });
      const result = (await response.json().catch(() => null))?.result;
      if (!result || result.success === false) {
        setError(result?.message ?? "Could not record the payment.");
        return;
      }
      onPaid(
        `Paid ${money(Number(result.amountApplied))}. Remaining fines: ${money(Number(result.remainingFines))}.`,
      );
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4 no-print"
      onClick={() => !busy && onClose()}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="pay-fine-title"
        onSubmit={(event) => void handleSubmit(event)}
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-sm rounded-2xl bg-white p-6 text-left shadow-xl"
      >
        <h2 id="pay-fine-title" className="text-xl font-bold text-slate-800">
          Pay fine
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          You currently owe <strong>{money(owed)}</strong> on <em>{loan.title}</em>. The amount you
          pay is subtracted from this fine and from your fine total.
        </p>
        <label htmlFor="pay-amount" className="mb-2 mt-4 block text-sm font-medium text-slate-700">
          Amount to pay ($)
        </label>
        <input
          id="pay-amount"
          type="text"
          inputMode="decimal"
          value={amount}
          onChange={(event) => {
            setAmount(event.target.value);
            setError(null);
          }}
          autoFocus
          onFocus={(event) => event.currentTarget.select()}
          className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-200"
        />
        {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="cursor-pointer rounded-full border border-slate-300 px-6 py-3 font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="cursor-pointer rounded-full bg-blue-600 px-6 py-3 font-semibold text-white transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-300 disabled:opacity-60"
          >
            {busy ? "Paying…" : "Submit"}
          </button>
        </div>
      </form>
    </div>
  );
}
