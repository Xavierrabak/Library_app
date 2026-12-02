"use client";

import { useEffect, useState } from "react";
import { buttonClass, callApi, inputClass, type ShelfOption } from "../_components/api";

const MAX_CAPACITY = 50;
const CAPACITY_CHOICES = Array.from({ length: MAX_CAPACITY }, (_, i) => i + 1);

export function CreateShelfModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (shelf: ShelfOption) => void;
}) {
  const [capacity, setCapacity] = useState(String(MAX_CAPACITY));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [busy, onClose]);

  async function handleCreate() {
    setBusy(true);
    setError(null);
    const data = await callApi("/api/librarian/shelves", "POST", { capacity });
    setBusy(false);
    if (!data.ok) {
      setError(data.error ?? "Could not create the shelf.");
      return;
    }
    onCreated(data.shelf as ShelfOption);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4"
      onClick={() => !busy && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-shelf-title"
        className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="create-shelf-title" className="text-xl font-bold text-slate-800">
          Create a shelf
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Choose how many books the new shelf can hold (up to {MAX_CAPACITY}).
        </p>
        <label htmlFor="shelf-capacity" className="mb-2 mt-4 block text-sm font-medium text-slate-700">
          Capacity
        </label>
        <select
          id="shelf-capacity"
          value={capacity}
          onChange={(event) => {
            setCapacity(event.target.value);
            setError(null);
          }}
          className={inputClass}
          autoFocus
        >
          {CAPACITY_CHOICES.map((n) => (
            <option key={n} value={n}>
              {n} {n === 1 ? "book" : "books"}
            </option>
          ))}
        </select>
        {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-full border border-slate-300 px-6 py-3 font-semibold text-slate-700 cursor-pointer transition hover:bg-slate-50 disabled:opacity-60"
          >
            Cancel
          </button>
          <button type="button" onClick={() => void handleCreate()} disabled={busy} className={buttonClass}>
            {busy ? "Creating…" : "Create shelf"}
          </button>
        </div>
      </div>
    </div>
  );
}
