"use client";

import { HoldTable } from "./HoldTable";
import { LoanTable } from "./LoanTable";
import { ReturnTable } from "./ReturnTable";
import { ShelfTable } from "./ShelfTable";

export function ReportViewer(props: any) {
  return (
    <div className="mt-8 space-y-6 w-full">
      {props.reportData.reportType == "loans" && (
        <LoanTable loans={props.reportData.loans} />
      )}
      {props.reportData.reportType == "returns" && (
        <ReturnTable returns={props.reportData.returns} />
      )}
      {props.reportData.reportType == "holds" && (
        <HoldTable holds={props.reportData.holds} />
      )}
      {props.reportData.reportType == "patronOverview" && (
        <div className="flex flex-col wrap justify-center items-start gap-6">
          <div className="w-full">
            <h2>Loans</h2>
            <LoanTable loans={props.reportData.loans} />
          </div>
          <div className="w-full">
            <h2>Returns</h2>
            <ReturnTable returns={props.reportData.returns} />
          </div>
          <div className="w-full">
            <h2>Holds</h2>
            <HoldTable holds={props.reportData.holds} />
          </div>
        </div>
      )}
      {props.reportData.reportType == "shelf" && (
        <ShelfTable booksOnShelf={props.reportData.booksOnShelf} />
      )}
    </div>
  );
}
