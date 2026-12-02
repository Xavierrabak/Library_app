import type { ReactNode } from "react";
import type { LoanInfo } from "@/lib/reports";

export function LoanTable(props: {
  loans: LoanInfo[];
  includeActorID?: boolean;
  // Optional extra column (e.g. a Renew button); omitted on the reports pages.
  renderAction?: (loan: LoanInfo) => ReactNode;
}) {
  return props.loans.length != 0 ? (
    <table className="w-full text-left table-auto min-w-max">
      <thead>
        <tr className="bg-slate-200">
          <th className="p-4 border-b border-blue-gray-100 bg-blue-gray-50">
            <p className="block font-sans text-sm antialiased font-normal leading-none text-blue-gray-900 opacity-70">
              Book ID
            </p>
          </th>
          <th className="p-4 border-b border-blue-gray-100 bg-blue-gray-50">
            <p className="block font-sans text-sm antialiased font-normal leading-none text-blue-gray-900 opacity-70">
              ISBN
            </p>
          </th>
          <th className="p-4 border-b border-blue-gray-100 bg-blue-gray-50">
            <p className="block font-sans text-sm antialiased font-normal leading-none text-blue-gray-900 opacity-70">
              Shelf ID
            </p>
          </th>
          <th className="p-4 border-b border-blue-gray-100 bg-blue-gray-50">
            <p className="block font-sans text-sm antialiased font-normal leading-none text-blue-gray-900 opacity-70">
              Copy Number
            </p>
          </th>
          <th className="p-4 border-b border-blue-gray-100 bg-blue-gray-50">
            <p className="block font-sans text-sm antialiased font-normal leading-none text-blue-gray-900 opacity-70">
              Title
            </p>
          </th>
          {(props.includeActorID ?? true) && (
            <th className="p-4 border-b border-blue-gray-100 bg-blue-gray-50">
              <p className="block font-sans text-sm antialiased font-normal leading-none text-blue-gray-900 opacity-70">
                On Loan To
              </p>
            </th>
          )}
          <th className="p-4 border-b border-blue-gray-100 bg-blue-gray-50">
            <p className="block font-sans text-sm antialiased font-normal leading-none text-blue-gray-900 opacity-70">
              Loan Date
            </p>
          </th>
          <th className="p-4 border-b border-blue-gray-100 bg-blue-gray-50">
            <p className="block font-sans text-sm antialiased font-normal leading-none text-blue-gray-900 opacity-70">
              Due Date
            </p>
          </th>
          <th className="p-4 border-b border-blue-gray-100 bg-blue-gray-50">
            <p className="block font-sans text-sm antialiased font-normal leading-none text-blue-gray-900 opacity-70">
              Fines
            </p>
          </th>
          {props.renderAction && (
            <th className="p-4 border-b border-blue-gray-100 bg-blue-gray-50 no-print">
              <p className="block font-sans text-sm antialiased font-normal leading-none text-blue-gray-900 opacity-70">
                Action
              </p>
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {props.loans.map((loan) => (
          <tr
            key={`${loan.bookId}-${loan.copyNumber}`}
            className="even:bg-slate-100"
          >
            <td className="p-4 border-b border-blue-gray-50">
              <p className="block font-sans text-sm antialiased font-normal leading-normal text-blue-gray-900">
                {loan.bookId}
              </p>
            </td>
            <td className="p-4 border-b border-blue-gray-50">
              <p className="block font-sans text-sm antialiased font-normal leading-normal text-blue-gray-900">
                {loan.isbn}
              </p>
            </td>
            <td className="p-4 border-b border-blue-gray-50">
              <p className="block font-sans text-sm antialiased font-normal leading-normal text-blue-gray-900">
                {loan.shelfID}
              </p>
            </td>
            <td className="p-4 border-b border-blue-gray-50">
              <p className="block font-sans text-sm antialiased font-normal leading-normal text-blue-gray-900">
                {loan.copyNumber}
              </p>
            </td>
            <td className="p-4 border-b border-blue-gray-50">
              <p className="block font-sans text-sm antialiased font-normal leading-normal text-blue-gray-900">
                {loan.bookTitle}
              </p>
            </td>
            {(props.includeActorID ?? true) && (
              <td className="p-4 border-b border-blue-gray-50">
                <p className="block font-sans text-sm antialiased font-normal leading-normal text-blue-gray-900">
                  {loan.onLoanTo}
                </p>
              </td>
            )}
            <td className="p-4 border-b border-blue-gray-50">
              <p className="block font-sans text-sm antialiased font-normal leading-normal text-blue-gray-900">
                {UTCFormat.format(loan.loanDate)}
              </p>
            </td>
            <td className="p-4 border-b border-blue-gray-50">
              <p className="block font-sans text-sm antialiased font-normal leading-normal text-blue-gray-900">
                {UTCFormat.format(loan.dueDate)}
              </p>
            </td>
            <td className="p-4 border-b border-blue-gray-50">
              <p className="block font-sans text-sm antialiased font-normal leading-normal text-blue-gray-900">
                ${loan.fines}
              </p>
            </td>
            {props.renderAction && (
              <td className="p-4 border-b border-blue-gray-50 no-print">
                {props.renderAction(loan)}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  ) : (
    <div className="h-24 w-full flex justify-center items-center p-6 rounded-lg border border-dashed border-slate-300">
      <p className="text-sm">No loans found.</p>
    </div>
  );
}

const UTCFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "UCT",
});
