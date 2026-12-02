"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { StatusBadges } from "./StatusBadges";

interface Book {
  id: number;
  isbn: string | null;
  title: string;
  genre: string;
  year: number | null;
  authors: string[];
  copies: number;
  onShelf: number;
  checkedOut: number;
  onHold: number;
}

interface SearchResponse {
  total: number;
  books: Book[];
  genres: string[];
}

export default function Search() {
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState("All");
  const [status, setStatus] = useState("All");
  const [refresh, setRefresh] = useState(0);
  const [data, setData] = useState<SearchResponse | null>(null);
  const [genres, setGenres] = useState<string[]>([]);
  const [error, setError] = useState("");

  // Searches as you type; clearing the box lists the whole catalog again.
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ query, genre, status });
        const response = await fetch(`/api/search?${params}`);
        const body = await response.json();
        if (cancelled) return;
        if (!response.ok) {
          setError(body.error ?? "Unable to search the catalog.");
          return;
        }
        setError("");
        setData(body);
        setGenres(body.genres);
      } catch {
        if (!cancelled) setError("Unable to search the catalog.");
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, genre, status, refresh]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRefresh((n) => n + 1);
  }

  const results = data?.books ?? [];

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-12">
      <section className="mx-auto max-w-5xl">
        <div className="rounded-2xl bg-blue-700 p-8 text-white shadow-xl">
          <Link
            href="/UserDash"
            className="mb-6 inline-block text-sm font-medium text-blue-100 hover:text-white hover:underline"
          >
            &larr; Back to main menu
          </Link>
          <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-blue-200">
            Library Collection
          </p>
          <h1 className="mb-2 text-3xl font-bold">Book Search</h1>
          <p className="mb-6 text-blue-100">
            Search by title, author, ISBN, series or genre.
          </p>

          <form
            onSubmit={handleSubmit}
            className="grid gap-3 sm:grid-cols-[1fr_auto_auto_auto]"
          >
            <label htmlFor="book-search" className="sr-only">
              Search books
            </label>
            <input
              id="book-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Enter a title, author or ISBN"
              className="rounded-lg bg-white px-4 py-3 text-slate-900 outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-yellow-300"
            />

            <label htmlFor="category" className="sr-only">
              Filter by Genre
            </label>
            <select
              id="category"
              value={genre}
              onChange={(event) => setGenre(event.target.value)}
              className="rounded-lg bg-white px-4 py-3 text-slate-900 outline-none focus:ring-2 focus:ring-yellow-300"
            >
              <option value="All">All genres</option>
              {genres.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>

            <label htmlFor="status" className="sr-only">
              Filter by status
            </label>
            <select
              id="status"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className="rounded-lg bg-white px-4 py-3 text-slate-900 outline-none focus:ring-2 focus:ring-yellow-300"
            >
              <option value="All">All statuses</option>
              <option value="onShelf">On shelf</option>
              <option value="checkedOut">Checked out</option>
              <option value="onHold">On hold</option>
              <option value="noCopies">Not on a shelf</option>
            </select>

            <button
              type="submit"
              className="rounded-lg bg-yellow-400 px-6 py-3 font-bold text-yellow-950 transition hover:bg-yellow-300 focus:outline-none focus:ring-2 focus:ring-yellow-200"
            >
              Search
            </button>
          </form>
        </div>

        <section className="mt-8">
          {error && (
            <p className="mb-4 rounded-xl bg-red-50 p-4 text-red-800 shadow-md">{error}</p>
          )}
          {data && (
            <h2 className="mb-4 text-2xl font-bold text-slate-800">
              {data.total === results.length
                ? `Results (${data.total})`
                : `Results (showing ${results.length} of ${data.total}, refine your search to narrow it down)`}
            </h2>
          )}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {results.map((book) => (
              <Link
                key={book.id}
                href={`/Search/${encodeURIComponent(book.title)}`}
                className="flex flex-col rounded-xl bg-white p-5 shadow-md transition hover:-translate-y-1 hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-blue-300"
              >
                <p className="mb-2 text-sm font-semibold text-blue-600">
                  {book.genre}
                  {book.year ? ` · ${book.year}` : ""}
                </p>
                <h3 className="font-bold text-slate-800">{book.title}</h3>
                <p className="mt-2 text-slate-600">
                  {book.authors.length ? `by ${book.authors.join(", ")}` : "Author unknown"}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <StatusBadges book={book} />
                </div>
                <p className="mt-4 text-sm font-semibold text-blue-700">
                  View borrowing options
                </p>
              </Link>
            ))}
          </div>
          {data && results.length === 0 && (
            <p className="rounded-xl bg-white p-6 text-slate-600 shadow-md">
              No books found. Try a different search.
            </p>
          )}
        </section>
      </section>
    </main>
  );
}
