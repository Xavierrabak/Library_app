"use client";

import { AccountTable } from "@/app/_components/AccountTable";
import type { ReportInfo } from "@/lib/reports";
import { HoldTable } from "../../../_components/HoldTable";
import { LoanTable } from "../../../_components/LoanTable";
import { ReturnTable } from "../../../_components/ReturnTable";
import { ShelfTable } from "./ShelfTable";

export function ReportViewer({
  reportData: report,
}: {
  reportData: ReportInfo;
}) {
  // Lists that don't apply to this report type arrive undefined; the tables expect arrays.
  const props = {
    reportData: {
      ...report,
      loans: report.loans ?? [],
      holds: report.holds ?? [],
      returns: report.returns ?? [],
      booksOnShelf: report.booksOnShelf ?? [],
    },
  };
  return (
    <>
      {props.reportData.reportType == "loans" && (
        <div className="mt-8 space-y-6 w-full rounded-2xl bg-white p-6 shadow-md print-remove-shadow">
          <LoanTable loans={props.reportData.loans} />
        </div>
      )}
      {props.reportData.reportType == "returns" && (
        <div className="mt-8 space-y-6 w-full rounded-2xl bg-white p-6 shadow-md print-remove-shadow">
          <ReturnTable returns={props.reportData.returns} />
        </div>
      )}
      {props.reportData.reportType == "holds" && (
        <div className="mt-8 space-y-6 w-full rounded-2xl bg-white p-6 shadow-md print-remove-shadow">
          <HoldTable holds={props.reportData.holds} />
        </div>
      )}
      {props.reportData.reportType == "patronOverview" && (
        <div className="flex flex-col wrap justify-center items-start gap-6">
          <div className="mt-8 w-full rounded-2xl bg-white p-6 shadow-md print-remove-shadow text-slate-500">
            <h2 className="mb-4 text-xl font-bold text-slate-800">
              {capitalizeFirstLetter(
                props.reportData.accountInfo?.accountType ?? "",
              )}{" "}
              Account Details
            </h2>
            <AccountTable accountInfo={props.reportData.accountInfo} />
          </div>
          <div className="space-y-6 w-full rounded-2xl bg-white p-6 shadow-md print-remove-shadow text-slate-500">
            <h2 className="mb-4 text-xl font-bold text-slate-800">Loans</h2>
            <LoanTable loans={props.reportData.loans} />
          </div>
          <div className="space-y-6 w-full rounded-2xl bg-white p-6 shadow-md print-remove-shadow text-slate-500">
            <h2 className="mb-4 text-xl font-bold text-slate-800">Returns</h2>
            <ReturnTable returns={props.reportData.returns} />
          </div>
          <div className="space-y-6 w-full rounded-2xl bg-white p-6 shadow-md print-remove-shadow text-slate-500">
            <h2 className="mb-4 text-xl font-bold text-slate-800">Holds</h2>
            <HoldTable holds={props.reportData.holds} />
          </div>
        </div>
      )}
      {props.reportData.reportType == "shelf" && (
        <div className="mt-8 space-y-6 w-full rounded-2xl bg-white p-6 shadow-md print-remove-shadow text-slate-500">
          <ShelfTable booksOnShelf={props.reportData.booksOnShelf} />
        </div>
      )}
    </>
  );
}

function capitalizeFirstLetter(val: string) {
  return String(val).charAt(0).toUpperCase() + String(val).slice(1);
}
