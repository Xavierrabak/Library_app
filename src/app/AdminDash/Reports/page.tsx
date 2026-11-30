import { connection } from "next/server";
import { Suspense } from "react";
import { ReportForm } from "./ReportForm";

async function ReportContent() {
  await connection();
  return <ReportForm />;
}

export default function Reports() {
  return (
    <main className="min-h-screen flex items-center bg-slate-100 px-4 py-12">
      <section className="mx-auto max-w-2xl rounded-2xl bg-white p-8 shadow-xl">
        <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-blue-600">
          Librarian Tools
        </p>
        <h1 className="text-3xl font-bold text-slate-800">Generate Report</h1>
        <p className="mt-2 text-slate-600">
          Generate a report on transactions or a specific patron/shelf.
        </p>
        <Suspense
          fallback={
            <p className="mt-8 text-slate-500">Loading report form...</p>
          }
        >
          <ReportContent />
        </Suspense>
      </section>
    </main>
  );
}
