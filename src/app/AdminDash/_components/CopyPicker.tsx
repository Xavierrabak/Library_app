"use client";

import { useEffect, useRef, useState } from "react";
import { buttonClass, callApi, inputClass } from "./api";

export interface PickedCopy {
  bookId: number;
  copyNumber: number;
  title: string;
  isbn: string | null;
  // null when the copy has been taken off the shelves.
  shelfId: number | null;
  status: string | null;
}

// A search hit: a copy, or just the book when it has no copies (copyNumber null).
interface SearchHit extends Omit<PickedCopy, "copyNumber"> {
  copyNumber: number | null;
}

const OFF_SHELF_REASON: Record<string, string> = {
  onLoan: "on loan",
  onHold: "on hold",
  onLoanAndOnHold: "on loan, on hold",
};

// Anything that isn't sitting on a shelf (on loan, on hold, or no copy at all) is off the shelf.
function ShelfBadge({ status }: { status: string | null }) {
  const onShelf = status === "onShelf";
  return (
    <span
      className={`ml-2 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${
        onShelf ? "bg-green-100 text-green-800" : "bg-slate-200 text-slate-700"
      }`}
    >
      {onShelf ? "onShelf" : "offShelf"}
    </span>
  );
}

export function CopyPicker({
  selected,
  onSelect,
  includeBooksWithoutCopies = false,
  refreshToken = 0,
}: {
  selected: PickedCopy | null;
  onSelect: (copy: PickedCopy) => void;
  // Lists every matching book in the catalog, including ones with no copies, and marks each
  // result onShelf or offShelf. Books without a copy are shown but can't be selected.
  includeBooksWithoutCopies?: boolean;
  // Change this to re-run the last search (e.g. after a copy was moved) so the list isn't stale.
  refreshToken?: number;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchHit[] | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const lastQuery = useRef("");

  async function search(term = query) {
    lastQuery.current = term;
    setLoading(true);
    setError("");
    const data = await callApi(
      `/api/librarian/copies?q=${encodeURIComponent(term)}${includeBooksWithoutCopies ? "&all=1" : ""}`,
      "GET",
    );
    setLoading(false);
    if (!data.ok) {
      setError(data.error ?? "Search failed.");
      setResults(null);
      return;
    }
    setResults(data.copies as SearchHit[]);
    setTruncated(data.truncated === true);
  }

  useEffect(() => {
    if (refreshToken > 0 && lastQuery.current) void search(lastQuery.current);
    // Only a new refreshToken should re-run the search.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshToken]);

  return (
    <div>
      <label htmlFor="copy-search" className="mb-2 block text-sm font-medium text-slate-700">
        {includeBooksWithoutCopies ? "Find a book (title or ISBN)" : "Find a book copy (title or ISBN)"}
      </label>
      <div className="flex gap-2">
        <input
          id="copy-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void search();
            }
          }}
          className={inputClass}
        />
        <button type="button" onClick={() => void search()} disabled={loading} className={buttonClass}>
          Search
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      {results && results.length === 0 && (
        <p className="mt-2 text-sm text-slate-500">
          {includeBooksWithoutCopies ? "No books found." : "No copies found."}
        </p>
      )}
      {results && results.length > 0 && (
        <ul className="mt-3 max-h-64 divide-y divide-slate-200 overflow-y-auto rounded-lg border border-slate-200">
          {results.map((hit) => {
            const key = `${hit.bookId}-${hit.copyNumber ?? "none"}`;
            const isbn = hit.isbn ? ` · ISBN ${hit.isbn}` : "";
            if (hit.copyNumber === null) {
              return (
                <li key={key} className="px-4 py-3 text-sm">
                  <span className="font-medium text-slate-800">{hit.title}</span>
                  <ShelfBadge status={null} />
                  <span className="block text-slate-500">
                    No copies in the library{isbn}
                  </span>
                </li>
              );
            }
            const copy = hit as PickedCopy;
            const isSelected =
              selected?.bookId === copy.bookId && selected.copyNumber === copy.copyNumber;
            return (
              <li key={key}>
                <button
                  type="button"
                  onClick={() => onSelect(copy)}
                  className={`w-full px-4 py-3 text-left text-sm hover:bg-blue-50 ${
                    isSelected ? "bg-blue-100" : ""
                  }`}
                >
                  <span className="font-medium text-slate-800">{copy.title}</span>
                  {includeBooksWithoutCopies && <ShelfBadge status={copy.status} />}
                  <span className="block text-slate-500">
                    Copy #{copy.copyNumber}
                    {isbn}
                    {copy.shelfId === null
                      ? " · Not on a shelf"
                      : ` · Shelf ${copy.shelfId} · ${
                          includeBooksWithoutCopies && copy.status !== "onShelf"
                            ? (OFF_SHELF_REASON[copy.status ?? ""] ?? copy.status ?? "unknown")
                            : (copy.status ?? "unknown")
                        }`}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {truncated && (
        <p className="mt-2 text-sm text-slate-500">
          Showing the first {results?.length} matches. Refine your search to narrow it down.
        </p>
      )}
    </div>
  );
}
