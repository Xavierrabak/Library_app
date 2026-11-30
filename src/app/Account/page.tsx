import "@/app/noPrint.css";
import { ServiceError } from "@/lib/errors";
import { generatePatronReport } from "@/lib/reports";
import { SESSION_COOKIE, verifySession } from "@/lib/sessionToken";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { PrintButton } from "../_components/PrintButton";
import { AccountOverview } from "./AccountOverview";

async function AccountContent() {
  try {
    await connection();
    const session = await verifySession(
      (await cookies()).get(SESSION_COOKIE)?.value,
    );
    const data = await generatePatronReport(session!.loginId);

    return <AccountOverview reportData={data} />;
  } catch (e) {
    if (e instanceof ServiceError) {
      if (e.code == "ACCOUNT_NOT_FOUND") {
        return (
          <div className="h-24 w-lg flex justify-center items-center">
            <p>Account Not Found.</p>
          </div>
        );
      } else {
        return (
          <div className="h-24 w-lg flex justify-center items-center">
            <p>Invalid Data.</p>
          </div>
        );
      }
    } else {
      return (
        <div className="h-24 w-lg flex justify-center items-center">
          <p>Invalid Data.</p>
        </div>
      );
    }
  }
}

export default function Account() {
  return (
    <main className="min-h-screen flex items-center bg-slate-100 px-4 py-12">
      <section className="mx-auto max-w-full">
        <div className="mb-8 rounded-2xl bg-white p-8 shadow-xl print-remove-shadow">
          <div className="flex justify-between items-center">
            <h1 className="text-3xl font-bold text-slate-800">My Account</h1>
            <PrintButton />
          </div>
          <p className="mt-2 text-slate-600">
            View your account details, currently checked out books, holds, and
            returns.
          </p>
        </div>
        <Suspense
          fallback={<p className="mt-8 text-slate-500">Loading report...</p>}
        >
          <AccountContent />
        </Suspense>
      </section>
    </main>
  );
}
