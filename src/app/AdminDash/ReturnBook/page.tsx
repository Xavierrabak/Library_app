import Link from "next/link";
import { ReturnBookForm } from "./ReturnBookForm";

export default function ReturnBook() {
  return (
    <main className="min-h-screen bg-slate-100 px-4 py-12">
      <section className="mx-auto max-w-3xl rounded-2xl bg-white p-8 shadow-xl">
        <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-blue-600">
          Librarian Tools
        </p>
        <h1 className="text-3xl font-bold text-slate-800">Return a book</h1>
        <p className="mt-2 text-slate-600">
          Find the checked-out book and mark it returned. Overdue loans are fined at $1 per day past
          the due date, and the copy goes back on the shelf unless another patron is waiting.
        </p>
        <ReturnBookForm />
        <Link href="/AdminDash" className="mt-8 inline-block text-sm text-blue-600 hover:underline">
          Back to dashboard
        </Link>
      </section>
    </main>
  );
}
