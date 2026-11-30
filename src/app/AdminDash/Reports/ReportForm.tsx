"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonClass, inputClass } from "../_components/api";

enum ReportType {
  loans = "Loans",
  holds = "Holds",
  returns = "Returns",
  patronOverview = "Patron Overview",
  shelf = "Books on Shelf",
}

const REPORTS_NEEDING_DATE = [
  ReportType.loans,
  ReportType.holds,
  ReportType.returns,
];

const REPORTS_NEEDING_PATRON_ID = [
  ReportType.loans,
  ReportType.holds,
  ReportType.returns,
  ReportType.patronOverview,
];

const REPORTS_NEEDING_SHELF_ID = [ReportType.shelf];

export function ReportForm() {
  const [reportType, setReportType] = useState<
    ReportType | "DEFAULT" | undefined
  >();
  const [startDate, setStartDate] = useState<string | undefined>("");
  const [endDate, setEndDate] = useState<string | undefined>("");
  const [patronID, setPatronID] = useState<string | undefined>("");
  const [shelfID, setShelfID] = useState<string | undefined>("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function generateReport() {
    if (
      !reportType ||
      (REPORTS_NEEDING_SHELF_ID.includes(ReportType[reportType]) && !shelfID) ||
      busy
    )
      return;
    setBusy(true);

    setMessage({
      ok: true,
      text: "Redirecting to Report Viewer...",
    });

    router.push(
      `/AdminDash/Reports/ReportViewer?reportType=${reportType}${startDate ? `&startDate=${startDate}` : ""}${endDate ? `&endDate=${endDate}` : ""}${patronID ? `&patronID=${patronID}` : ""}${shelfID ? `&shelfID=${shelfID}` : ""}`,
    );

    setMessage(null);
    reset();

    setBusy(false);
  }

  function reset(resetType = true) {
    if (resetType) {
      setReportType("DEFAULT");
    }

    setStartDate("");
    setEndDate("");
    setPatronID("");
    setShelfID("");
    setMessage(null);
  }

  return (
    <div className="mt-8 space-y-6">
      <div>
        <label
          htmlFor="report-type"
          className="mb-2 block text-sm font-medium text-slate-700"
        >
          Report type
        </label>
        <select
          id="report-type"
          defaultValue="DEFAULT"
          value={reportType}
          onChange={(event) => {
            setReportType(event.target.value as unknown as ReportType);
            reset(false);
          }}
          className={inputClass}
        >
          <option className="hidden" disabled value="DEFAULT">
            Select a Report Type
          </option>
          {(Object.keys(ReportType) as Array<keyof typeof ReportType>).map(
            (reportType) => (
              <option key={reportType} value={reportType}>
                {ReportType[reportType]}
              </option>
            ),
          )}
        </select>
      </div>
      {REPORTS_NEEDING_DATE.includes(
        ReportType[reportType as unknown as ReportType],
      ) && (
        <div>
          <label
            htmlFor="date-range"
            className="mb-2 block text-sm font-medium text-slate-700"
          >
            Date range (leave blank for no range)
          </label>
          <div id="date-range" className="flex gap-6">
            <input
              id="start-date"
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              className={inputClass}
            />
            <input
              id="end-date"
              type="date"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
              className={inputClass}
            />
          </div>
        </div>
      )}
      {REPORTS_NEEDING_PATRON_ID.includes(ReportType[reportType]) && (
        <div>
          <label
            htmlFor="patron-id"
            className="mb-2 block text-sm font-medium text-slate-700"
          >
            Patron ID{" "}
            {reportType != "patronOverview"
              ? "(leave blank for all)"
              : "(required)"}
          </label>
          <input
            id="patron-id"
            value={patronID}
            onChange={(e) => setPatronID(e.target.value)}
            className={inputClass}
          />
        </div>
      )}
      {REPORTS_NEEDING_SHELF_ID.includes(ReportType[reportType]) && (
        <div>
          <label
            htmlFor="shelf-id"
            className="mb-2 block text-sm font-medium text-slate-700"
          >
            Shelf ID (required)
          </label>
          <input
            id="shelf-id"
            type="number"
            value={shelfID}
            onChange={(e) => setShelfID(e.target.value)}
            className={inputClass}
          />
        </div>
      )}
      <button
        type="button"
        onClick={() => void generateReport()}
        disabled={
          !reportType ||
          (!patronID && reportType == "patronOverview") ||
          (startDate && endDate && !(startDate <= endDate)) ||
          (REPORTS_NEEDING_SHELF_ID.includes(ReportType[reportType]) &&
            !shelfID) ||
          busy
        }
        className={`w-full ${buttonClass}`}
      >
        Create Report
      </button>
      {message && (
        <p
          className={`rounded-lg p-4 text-sm ${message.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}
        >
          {message.text}
        </p>
      )}
      <div className="flex justify-between items-center">
        <Link
          href="/AdminDash"
          className="text-sm text-blue-600 hover:underline"
        >
          Back to dashboard
        </Link>
        <button
          className="text-sm text-blue-600 cursor-pointer hover:underline"
          onClick={() => void reset()}
        >
          Reset form
        </button>
      </div>
    </div>
  );
}
