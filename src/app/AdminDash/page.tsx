import Link from "next/link";
import { NextDayPanel } from "./NextDayPanel";

const tools = [
  {
    href: "/AdminDash/AddBook",
    title: "Add a book",
    text: "Add a new book or an extra copy.",
  },
  {
    href: "/AdminDash/RemoveBook",
    title: "Remove a book",
    text: "Remove an eligible copy.",
  },
  {
    href: "/AdminDash/MoveBook",
    title: "Move a book",
    text: "Move a copy to another shelf.",
  },
  {
    href: "/AdminDash/Reports",
    title: "Generate Report",
    text: "Create database/patron reports.",
  },
];

export default function AdminDash() {
  return (
    <main className="min-h-screen bg-slate-100 px-4 py-12">
      <section className="mx-auto max-w-3xl rounded-2xl bg-white p-8 shadow-xl">
        <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-blue-600">
          Librarian Tools
        </p>
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-3xl font-bold text-slate-800">
            Librarian Dashboard
          </h1>
          <div className="flex shrink-0 gap-2">
            <Link
              href="/AdminDash/Users"
              className="rounded-full bg-blue-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-300"
            >
              Search for user
            </Link>
            <Link
              href="/CreateAccount"
              className="rounded-full bg-blue-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-300"
            >
              Create a user
            </Link>
          </div>
        </div>
        <ul className="mt-6 grid gap-3 sm:grid-cols-4">
          {tools.map((tool) => (
            <li key={tool.href}>
              <Link
                href={tool.href}
                className="block h-full rounded-xl border border-slate-200 p-4 hover:border-blue-600 hover:bg-blue-50"
              >
                <span className="font-semibold text-slate-800">
                  {tool.title}
                </span>
                <span className="mt-1 block text-sm text-slate-600">
                  {tool.text}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <Link
          href="/AdminDash/ReturnBook"
          className="mt-10 block rounded-xl border border-blue-600 bg-blue-600 p-6 text-white transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-300"
        >
          <span className="block text-xl font-semibold">Return a book</span>
          <span className="mt-1 block text-sm text-blue-100">
            Find a checked-out book and mark it returned. Overdue fines and waiting holds are
            handled automatically.
          </span>
        </Link>
        <NextDayPanel />
      </section>
    </main>
  );
}
