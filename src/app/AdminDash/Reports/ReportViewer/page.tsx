import "@/app/noPrint.css";
import { ServiceError } from "@/lib/errors";
import { generateReport, type ReportInfo } from "@/lib/reports";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PrintButton } from "../../../_components/PrintButton";
import { ReportViewer } from "./Viewer";

enum ReportType {
  loans = "Loan",
  holds = "Hold",
  returns = "Return",
  patronOverview = "Patron Overview",
  shelf = "Books on Shelf",
}

type ReportKey = keyof typeof ReportType;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// A repeated query parameter arrives as an array; use the first value.
const first = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

function toDate(value: string | undefined): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new ServiceError("INVALID_INPUT", `"${value}" is not a valid date.`);
  }
  return date;
}

function toShelfId(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const id = Number(value);
  if (!Number.isInteger(id)) {
    throw new ServiceError(
      "INVALID_INPUT",
      `"${value}" is not a valid shelf ID.`,
    );
  }
  return id;
}

async function ReportContent({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const params = await searchParams;
  const reportType = first(params.reportType) ?? "";
  const startDate = first(params.startDate);
  const endDate = first(params.endDate);
  const patronID = first(params.patronID);

  let data: ReportInfo;
  try {
    data = await generateReport(
      reportType,
      toDate(startDate),
      toDate(endDate),
      patronID,
      toShelfId(first(params.shelfID)),
    );
  } catch (e) {
    const code = e instanceof ServiceError ? e.code : undefined;
    if (code == "ACCOUNT_NOT_FOUND") {
      return (
        <div className="space-y-6 w-full rounded-2xl bg-white p-6 shadow-md print-remove-shadow">
          <div className="h-24 w-lg flex justify-center items-center p-6 rounded-lg border border-dashed border-slate-300">
            <p className="text-sm">Account Not Found.</p>
          </div>
        </div>
      );
    }
    if (code == "SHELF_NOT_FOUND") {
      return (
        <div className="space-y-6 w-full rounded-2xl bg-white p-6 shadow-md print-remove-shadow">
          <div className="h-24 w-lg flex justify-center items-center p-6 rounded-lg border border-dashed border-slate-300">
            <p>Shelf Not Found.</p>
          </div>
        </div>
      );
    }
    if (e instanceof ServiceError) {
      return (
        <div className="space-y-6 w-full rounded-2xl bg-white p-6 shadow-md print-remove-shadow">
          <div className="h-24 w-lg flex justify-center items-center p-6 rounded-lg border border-dashed border-slate-300">
            <p>Invalid Data.</p>
          </div>
        </div>
      );
    }
    return (
      <div className="h-24 w-lg flex justify-center items-center">
        <p>Invalid Data.</p>
      </div>
    );
  }

  // generateReport rejects unknown report types, so from here this is a real key.
  const label = ReportType[reportType as ReportKey];

  return (
    <>
      <div className="rounded-2xl bg-white p-8 shadow-xl print-remove-shadow">
        <div className="flex justify-between items-center gap-10">
          <h1 className="text-3xl font-bold text-slate-800">{label} Report</h1>
          <PrintButton />
        </div>
        {!data.accountInfo &&
          !patronID &&
          !startDate &&
          !endDate &&
          reportType != "patronOverview" &&
          reportType != "shelf" && (
            <p className="mt-2 text-slate-600">All {label}s</p>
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
      </div>
      <ReportViewer reportData={data} />
    </>
  );
}

export default async function ReportView({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <main className="min-h-screen flex items-center bg-slate-100 px-4 py-12">
      <section className="mx-auto max-w-full">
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
