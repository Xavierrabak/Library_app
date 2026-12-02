"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AccountTable } from "../_components/AccountTable";
import { HoldTable } from "../_components/HoldTable";
import { LoanTable } from "../_components/LoanTable";
import { ReturnTable } from "../_components/ReturnTable";

import type { LoanInfo, ReportInfo } from "@/lib/reports";

const LOAN_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

// A loan whose due date is more than one loan period after it started has already used its renewal.
function alreadyRenewed(loan: LoanInfo): boolean {
  return (
    new Date(loan.dueDate).getTime() - new Date(loan.loanDate).getTime() >
    LOAN_DAYS * DAY_MS
  );
}

export function AccountOverview({
  reportData: report,
}: {
  reportData: ReportInfo;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  async function renew(loan: LoanInfo) {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/circulation/live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "renew",
          isbn: loan.isbn,
          copyNumber: loan.copyNumber,
        }),
      });
      const result = (await response.json().catch(() => null))?.result;
      if (!result || result.success === false) {
        setMessage({
          ok: false,
          text: result?.message ?? "Could not renew this book.",
        });
        return;
      }
      setMessage({
        ok: true,
        text: `Renewed "${loan.bookTitle}". New due date: ${result.newDueDate}.`,
      });
      router.refresh();
    } catch {
      setMessage({ ok: false, text: "Could not reach the server." });
    } finally {
      setBusy(false);
    }
  }

  // Lists that are missing arrive undefined; the tables expect arrays.
  const props = {
    reportData: {
      ...report,
      loans: report.loans ?? [],
      holds: report.holds ?? [],
      returns: report.returns ?? [],
    },
  };
  return (
    <>
      <section className="mb-8 rounded-2xl bg-white p-6 shadow-md print-remove-shadow">
        <h2 className="mb-4 text-xl font-bold text-slate-800">
          {capitalizeFirstLetter(
            props.reportData.accountInfo?.accountType ?? "",
          )}{" "}
          Account Details
        </h2>
        <div className="rounded-lg border-slate-300 p-6 text-center text-slate-500">
          <AccountTable accountInfo={props.reportData.accountInfo} />
        </div>
      </section>
      <div className="space-y-6">
        <section className="rounded-2xl bg-white p-6 shadow-md print-remove-shadow">
          <h2 className="mb-4 text-xl font-bold text-slate-800">Loans</h2>
          {message && (
            <p
              role="status"
              className={`mb-4 rounded-lg px-4 py-3 text-sm no-print ${
                message.ok
                  ? "bg-green-50 text-green-800"
                  : "bg-red-50 text-red-800"
              }`}
            >
              {message.text}
            </p>
          )}
          <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-slate-500">
            <LoanTable
              loans={props.reportData.loans}
              includeActorID={false}
              renderAction={(loan) =>
                alreadyRenewed(loan) ? (
                  <span className="text-sm text-slate-500">Renewed</span>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void renew(loan)}
                    className="cursor-pointer rounded-full bg-blue-600 px-4 py-1 text-sm font-semibold text-white transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-300 disabled:opacity-60"
                  >
                    Renew
                  </button>
                )
              }
            />
          </div>
        </section>
        <section className="rounded-2xl bg-white p-6 shadow-md print-remove-shadow">
          <h2 className="mb-4 text-xl font-bold text-slate-800">Returns </h2>
          <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-slate-500">
            <ReturnTable
              returns={props.reportData.returns}
              includeActorID={false}
            />
          </div>
        </section>
        <section className="rounded-2xl bg-white p-6 shadow-md print-remove-shadow">
          <h2 className="mb-4 text-xl font-bold text-slate-800">Holds</h2>
          <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-slate-500">
            <HoldTable holds={props.reportData.holds} includeActorID={false} />
          </div>
        </section>
      </div>
    </>
  );
}

function capitalizeFirstLetter(val: string) {
  return String(val).charAt(0).toUpperCase() + String(val).slice(1);
}
