"use client";

import { useState } from "react";
import { buttonClass, callApi, inputClass, shelfLabel, type ShelfOption } from "../_components/api";
import { CopyPicker, type PickedCopy } from "../_components/CopyPicker";
import { CreateShelfModal } from "./CreateShelfModal";

export function MoveBookForm({ shelves: initialShelves }: { shelves: ShelfOption[] }) {
  const [shelves, setShelves] = useState(initialShelves);
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<PickedCopy | null>(null);
  const [destination, setDestination] = useState(initialShelves[0] ? String(initialShelves[0].id) : "");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // Bumped after a change so the search results re-load and show each copy's new state.
  const [refreshToken, setRefreshToken] = useState(0);

  // Re-reads the shelves so the dropdown's counts (and any shelf another librarian added) are current.
  function refreshShelves() {
    void callApi("/api/librarian/shelves", "GET").then((data) => {
      if (data.ok && Array.isArray(data.shelves)) setShelves(data.shelves as ShelfOption[]);
    });
  }

  function handleShelfCreated(shelf: ShelfOption) {
    setShelves((current) => [...current.filter((s) => s.id !== shelf.id), shelf]);
    setDestination(String(shelf.id));
    setCreating(false);
    setMessage({ ok: true, text: `Created shelf ${shelf.id} (holds up to ${shelf.capacity} books).` });
    refreshShelves();
  }

  async function handleMove() {
    if (!selected) return;
    const wasOffShelf = selected.shelfId === null;
    setBusy(true);
    const data = await callApi("/api/librarian/copies/move", "POST", {
      bookId: selected.bookId,
      copyNumber: selected.copyNumber,
      destinationShelfId: destination,
    });
    setBusy(false);
    if (!data.ok) {
      setMessage({ ok: false, text: data.error ?? "Could not move the copy." });
      return;
    }
    const to = data.toShelf as ShelfOption;
    setMessage({
      ok: true,
      text: data.moved
        ? `${wasOffShelf ? "Put on" : "Moved to"} shelf ${to.id} (${to.count}/${to.capacity}).`
        : `Already on shelf ${to.id}; nothing changed.`,
    });
    setSelected(
      data.moved
        ? { ...selected, shelfId: to.id, status: wasOffShelf ? "onShelf" : selected.status }
        : selected,
    );
    if (data.moved) {
      refreshShelves();
      setRefreshToken((n) => n + 1);
    }
  }

  async function handleRemoveFromShelf() {
    if (!selected) return;
    setBusy(true);
    const data = await callApi("/api/librarian/copies/remove-from-shelf", "POST", {
      bookId: selected.bookId,
      copyNumber: selected.copyNumber,
    });
    setBusy(false);
    if (!data.ok) {
      setMessage({ ok: false, text: data.error ?? "Could not take the copy off the shelf." });
      return;
    }
    setMessage({
      ok: true,
      text: `Took copy #${selected.copyNumber} of "${selected.title}" off its shelf. It is still in the library; use Put on shelf to shelve it again.`,
    });
    setSelected({ ...selected, shelfId: null, status: "offShelf" });
    refreshShelves();
    setRefreshToken((n) => n + 1);
  }

  return (
    <div className="mt-8 space-y-6">
      <CopyPicker
        selected={selected}
        onSelect={setSelected}
        includeBooksWithoutCopies
        refreshToken={refreshToken}
      />
      {selected && (
        <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-700">
          Selected: <strong>{selected.title}</strong>
          {selected.isbn ? ` (ISBN ${selected.isbn})` : ""}, copy #{selected.copyNumber}
          {selected.shelfId === null
            ? ", which is not on a shelf."
            : `, currently on shelf ${selected.shelfId}.`}
        </p>
      )}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <label htmlFor="destination-shelf" className="block text-sm font-medium text-slate-700">
            Destination shelf
          </label>
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="cursor-pointer text-sm font-semibold text-blue-600 hover:underline"
          >
            + Create a shelf
          </button>
        </div>
        <select
          id="destination-shelf"
          value={destination}
          onChange={(event) => setDestination(event.target.value)}
          className={inputClass}
        >
          {shelves.length === 0 && <option value="">No shelves exist yet</option>}
          {shelves.map((shelf) => (
            <option key={shelf.id} value={shelf.id}>
              {shelfLabel(shelf)}
            </option>
          ))}
        </select>
      </div>
      <button
        type="button"
        onClick={() => void handleMove()}
        disabled={!selected || !destination || busy}
        className={`w-full ${buttonClass}`}
      >
        {selected?.shelfId === null ? "Put on shelf" : "Move book"}
      </button>
      <div>
        <button
          type="button"
          onClick={() => void handleRemoveFromShelf()}
          disabled={!selected || selected.status !== "onShelf" || busy}
          className="w-full cursor-pointer rounded-full border-2 border-slate-400 px-6 py-3 font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-300 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Remove from shelf
        </button>
        <p className="mt-2 text-xs text-slate-500">
          Takes the selected copy off its shelf but keeps it in the library (it shows as offShelf and
          can&apos;t be borrowed until it is shelved again). Only copies currently on a shelf can be
          removed. To delete a copy from the database, use Remove a Book.
        </p>
      </div>
      {message && (
        <p className={`rounded-lg p-4 text-sm ${message.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>
          {message.text}
        </p>
      )}
      {creating && <CreateShelfModal onClose={() => setCreating(false)} onCreated={handleShelfCreated} />}
    </div>
  );
}
