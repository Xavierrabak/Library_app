import Link from "next/link";
import { Suspense } from "react";
import { EditUserForm } from "./EditUserForm";

async function EditUserContent({
  params,
}: {
  params: PageProps<"/AdminDash/Users/[loginId]">["params"];
}) {
  const { loginId } = await params;
  return <EditUserForm loginId={decodeURIComponent(loginId)} />;
}

export default function EditUser({ params }: PageProps<"/AdminDash/Users/[loginId]">) {
  return (
    <main className="min-h-screen bg-slate-100 px-4 py-12">
      <section className="mx-auto max-w-lg rounded-2xl bg-white p-8 shadow-xl">
        <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-blue-600">
          Librarian Tools
        </p>
        <h1 className="text-3xl font-bold text-slate-800">Edit user</h1>
        <Suspense fallback={<p className="mt-6 text-slate-500">Loading…</p>}>
          <EditUserContent params={params} />
        </Suspense>
        <Link href="/AdminDash/Users" className="mt-8 inline-block text-sm text-blue-600 hover:underline">
          Back to search
        </Link>
      </section>
    </main>
  );
}
