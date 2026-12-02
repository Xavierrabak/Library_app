"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AccountTable } from "../_components/AccountTable";
import { HoldTable } from "../_components/HoldTable";
import { LoanTable } from "../_components/LoanTable";
import { ReturnTable } from "../_components/ReturnTable";

import type { LoanInfo, ReportInfo } from "@/lib/reports";
import {
  LOAN_PERIOD_DAYS,
  MAX_FINES_FOR_SERVICE,
  RENEW_MAX_OVERDUE_DAYS,
} from "@/lib/config";
import { PayFineModal } from "./PayFineModal";

const DAY_MS = 24 * 60 * 60 * 1000;

// A loan whose due date is more than one loan period after it started has already used its renewal.
function alreadyRenewed(loan: LoanInfo): boolean {
  return (
    new Date(loan.dueDate).getTime() - new Date(loan.loanDate).getTime() >
    LOAN_PERIOD_DAYS * DAY_MS
  );
}

// `today` is the server's YYYY-MM-DD, so the page and the renewal rules agree on the date.
function daysOverdue(loan: LoanInfo, today: string): number {
  return Math.floor(
    (Date.parse(today) - new Date(loan.dueDate).getTime()) / DAY_MS,
  );
}

export function AccountOverview({
  reportData: report,
  today,
}: {
  reportData: ReportInfo;
  today: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [paying, setPaying] = useState<LoanInfo | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const owed = Number(report.accountInfo?.fines ?? 0);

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
      const removed = Number(result.finesRemoved ?? 0);
      setMessage({
        ok: true,
        text: `Renewed "${loan.bookTitle}". New due date: ${result.newDueDate}.${
          removed > 0 ? ` Your $${removed.toFixed(2)} fine was removed.` : ""
        }`,
      });
      router.refresh();
    } catch {
      setMessage({ ok: false, text: "Could not reach the server." });
    } finally {
      setBusy(false);
    }
  }

  function renderAction(loan: LoanInfo) {
    const renewed = alreadyRenewed(loan);
    const overdue = daysOverdue(loan, today);
    const canRenew =
      !renewed &&
      overdue <= RENEW_MAX_OVERDUE_DAYS &&
      owed <= MAX_FINES_FOR_SERVICE;
    const canPay = Number(loan.fines) > 0 && owed > 0;
    let note: string | null = null;
    if (!renewed && !canRenew) {
      note =
        overdue > RENEW_MAX_OVERDUE_DAYS
          ? `Can't renew: ${overdue} days overdue`
          : `Can't renew: you owe more than $${MAX_FINES_FOR_SERVICE}`;
    }
    return (
      <div className="flex flex-wrap items-center gap-2">
        {renewed && <span className="text-sm text-slate-500">Renewed</span>}
        {canRenew && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void renew(loan)}
            className="cursor-pointer rounded-full bg-blue-600 px-4 py-1 text-sm font-semibold text-white transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-300 disabled:opacity-60"
          >
            Renew
          </button>
        )}
        {canPay && (
          <button
            type="button"
            onClick={() => setPaying(loan)}
            className="cursor-pointer rounded-full border-2 border-red-600 px-4 py-1 text-sm font-semibold text-red-700 transition hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-300"
          >
            Pay fine
          </button>
        )}
        {note && <span className="text-xs text-slate-500">{note}</span>}
      </div>
    );
  }

  // Lists that are missing arrive undefined; the tables expect arrays. The Fines column shows what
  // is still owed on each loan (charged minus paid, never more than the account total).
  const props = {
    reportData: {
      ...report,
      loans: (report.loans ?? []).map((loan) => ({
        ...loan,
        fines: Math.min(
          Math.max(0, Number(loan.fines) - Number(loan.finesPaid ?? 0)),
          owed,
        ),
      })),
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
              renderAction={renderAction}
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
      {paying && (
        <PayFineModal
          loan={{
            isbn: paying.isbn,
            copyNumber: paying.copyNumber,
            title: paying.bookTitle,
          }}
          owed={Number(paying.fines)}
          onClose={() => setPaying(null)}
          onPaid={(text) => {
            setPaying(null);
            setMessage({ ok: true, text });
            router.refresh();
          }}
        />
      )}
    </>
  );
}

function capitalizeFirstLetter(val: string) {
  return String(val).charAt(0).toUpperCase() + String(val).slice(1);
}
