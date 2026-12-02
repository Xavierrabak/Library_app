"use client";

import { AccountTable } from "../_components/AccountTable";
import { HoldTable } from "../_components/HoldTable";
import { LoanTable } from "../_components/LoanTable";
import { ReturnTable } from "../_components/ReturnTable";

import type { ReportInfo } from "@/lib/reports";

export function AccountOverview({
  reportData: report,
}: {
  reportData: ReportInfo;
}) {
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
          <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-slate-500">
            <LoanTable loans={props.reportData.loans} includeActorID={false} />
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
