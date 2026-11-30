import "@/app/noPrint.css";
import { ServiceError } from "@/lib/errors";
import { generateReport } from "@/lib/reports";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PrintButton } from "./PrintButton";
import { ReportViewer } from "./Viewer";

enum ReportType {
  loans = "Loan",
  holds = "Hold",
  returns = "Return",
  patronOverview = "Patron Overview",
  shelf = "Books on Shelf",
}

async function ReportContent(props: any) {
  await connection();
  const { reportType, startDate, endDate, patronID, shelfID } =
    await props.searchParams;

  try {
    const data = await generateReport(
      reportType,
      startDate,
      endDate,
      patronID,
      shelfID,
    );

    return (
      <>
        <h1 className="text-3xl font-bold text-slate-800">
          {ReportType[reportType]} Report
        </h1>
        {!data.accountInfo &&
          !patronID &&
          !startDate &&
          !endDate &&
          reportType != "patronOverview" &&
          reportType != "shelf" && (
            <p className="mt-2 text-slate-600">All {ReportType[reportType]}s</p>
          )}
        {patronID && !data.accountInfo && (
          <p className="mt-2 text-slate-600">From Account: {patronID}</p>
        )}
        {startDate && !endDate && (
          <p className="mt-2 text-slate-600">
            After: {UTCFormat.format(Date.parse(startDate))}
          </p>
        )}
        {endDate && !startDate && (
          <p className="mt-2 text-slate-600">
            Before: {UTCFormat.format(Date.parse(endDate))}
          </p>
        )}
        {endDate && startDate && (
          <p className="mt-2 text-slate-600">
            {UTCFormat.format(Date.parse(startDate))} to{" "}
            {UTCFormat.format(Date.parse(endDate))}
          </p>
        )}
        {data.shelfInfo && (
          <p className="mt-2 text-slate-600">
            Shelf ID: {data.shelfInfo.id}{" "}
            {data.shelfInfo.capacity && data.shelfInfo.count
              ? ` | ${data.shelfInfo.count}/${data.shelfInfo.capacity} Books on Shelf `
              : ""}
          </p>
        )}
        {data.accountInfo && (
          <div>
            <p className="text-slate-600">
              Login ID: {data.accountInfo.loginId}
            </p>
            <p className="text-slate-600">Name: {data.accountInfo.name}</p>
            <p className="text-slate-600">
              Address: {data.accountInfo.address}
            </p>
            <p className="text-slate-600">Fines: ${data.accountInfo.fines}</p>
            <p className="text-slate-600">
              Account Type: {data.accountInfo.accountType}
            </p>
          </div>
        )}
        <ReportViewer reportData={data} />
      </>
    );
  } catch (e) {
    console.log(e);
    if (e instanceof ServiceError) {
      if (e.code == "ACCOUNT_NOT_FOUND") {
        return (
          <div className="h-24 w-lg flex justify-center items-center">
            <p>Account Not Found.</p>
          </div>
        );
      } else if (e.code == "SHELF_NOT_FOUND") {
        return (
          <div className="h-24 w-lg flex justify-center items-center">
            <p>Shelf Not Found.</p>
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

export default async function ReportView({ searchParams }) {
  return (
    <main className="min-h-screen flex items-center bg-slate-100 px-4 py-12">
      <section className="mx-auto max-w-full rounded-2xl bg-white p-8 shadow-xl print-remove-shadow">
        <div className="flex justify-between items-center">
          <p className="no-print mb-2 text-sm font-semibold uppercase tracking-widest text-blue-600">
            Librarian Tools
          </p>
          <PrintButton />
        </div>
        <Suspense
          fallback={<p className="mt-8 text-slate-500">Loading report...</p>}
        >
          <ReportContent searchParams={searchParams} />
        </Suspense>
        <Link
          href="/AdminDash/Reports"
          className="no-print mt-8 inline-block text-sm text-blue-600 hover:underline"
        >
          Back to report generator
        </Link>
      </section>
    </main>
  );
}

const UTCFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "UCT",
});
