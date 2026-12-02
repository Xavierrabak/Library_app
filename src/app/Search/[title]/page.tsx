import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getBookByTitle } from "@/lib/bookSearch";
import BookActions from "./BookActions";
import { StatusBadges } from "../StatusBadges";

type BookPageProps = {
  params: Promise<{ title: string }>;
};

export default function BookPage({ params }: BookPageProps) {
  return (
    <Suspense
      fallback={<p className="p-8 text-center text-slate-600">Loading...</p>}
    >
      <BookContent params={params} />
    </Suspense>
  );
}

async function BookContent({ params }: BookPageProps) {
  await connection();
  const { title } = await params;
  const book = await getBookByTitle(decodeURIComponent(title));

  if (!book) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
        <section className="rounded-2xl bg-white p-8 text-center shadow-xl">
          <h1 className="text-2xl font-bold text-slate-800">Book not found</h1>
          <Link href="/Search" className="mt-4 inline-block text-blue-700 hover:underline">
            Back to book search
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-12">
      <section className="w-full max-w-lg rounded-2xl bg-white p-8 shadow-xl">
        <Link href="/Search" className="text-sm font-medium text-blue-700 hover:underline">
          &larr; Back to book search
        </Link>

        <p className="mt-8 text-sm font-semibold uppercase tracking-wide text-blue-600">
          {book.genre}
        </p>
        <h1 className="mt-2 text-3xl font-bold text-slate-800">{book.title}</h1>
        <p className="mt-2 text-slate-600">
          {book.authors.length ? `by ${book.authors.join(", ")}` : "Author unknown"}
        </p>
        <dl className="mt-4 space-y-1 text-sm text-slate-600">
          {book.series && (
            <div>
              <dt className="inline font-medium text-slate-700">Series: </dt>
              <dd className="inline">{book.series}</dd>
            </div>
          )}
          {book.year && (
            <div>
              <dt className="inline font-medium text-slate-700">Published: </dt>
              <dd className="inline">{book.year}</dd>
            </div>
          )}
          {book.isbn && (
            <div>
              <dt className="inline font-medium text-slate-700">ISBN: </dt>
              <dd className="inline">{book.isbn}</dd>
            </div>
          )}
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          <StatusBadges book={book} />
        </div>

        <BookActions title={book.title} />
      </section>
    </main>
  );
}
