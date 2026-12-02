import type { HoldInfo } from "@/lib/reports";

export function HoldTable(props: {
  holds: HoldInfo[];
  includeActorID?: boolean;
}) {
  return props.holds.length != 0 ? (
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
                Hold By
              </p>
            </th>
          )}
          <th className="p-4 border-b border-blue-gray-100 bg-blue-gray-50">
            <p className="block font-sans text-sm antialiased font-normal leading-none text-blue-gray-900 opacity-70">
              Hold Date
            </p>
          </th>
          <th className="p-4 border-b border-blue-gray-100 bg-blue-gray-50">
            <p className="block font-sans text-sm antialiased font-normal leading-none text-blue-gray-900 opacity-70">
              Expiration Date
            </p>
          </th>
        </tr>
      </thead>
      <tbody>
        {props.holds.map((hold) => (
          <tr
            key={`${hold.bookId}-${hold.copyNumber}`}
            className="even:bg-slate-100"
          >
            <td className="p-4 border-b border-blue-gray-50">
              <p className="block font-sans text-sm antialiased font-normal leading-normal text-blue-gray-900">
                {hold.bookId}
              </p>
            </td>
            <td className="p-4 border-b border-blue-gray-50">
              <p className="block font-sans text-sm antialiased font-normal leading-normal text-blue-gray-900">
                {hold.isbn}
              </p>
            </td>
            <td className="p-4 border-b border-blue-gray-50">
              <p className="block font-sans text-sm antialiased font-normal leading-normal text-blue-gray-900">
                {hold.shelfID}
              </p>
            </td>
            <td className="p-4 border-b border-blue-gray-50">
              <p className="block font-sans text-sm antialiased font-normal leading-normal text-blue-gray-900">
                {hold.copyNumber}
              </p>
            </td>
            <td className="p-4 border-b border-blue-gray-50">
              <p className="block font-sans text-sm antialiased font-normal leading-normal text-blue-gray-900">
                {hold.bookTitle}
              </p>
            </td>
            {(props.includeActorID ?? true) && (
              <td className="p-4 border-b border-blue-gray-50">
                <p className="block font-sans text-sm antialiased font-normal leading-normal text-blue-gray-900">
                  {hold.onHoldTo}
                </p>
              </td>
            )}
            <td className="p-4 border-b border-blue-gray-50">
              <p className="block font-sans text-sm antialiased font-normal leading-normal text-blue-gray-900">
                {UTCFormat.format(hold.holdDate)}
              </p>
            </td>
            <td className="p-4 border-b border-blue-gray-50">
              <p className="block font-sans text-sm antialiased font-normal leading-normal text-blue-gray-900">
                {hold.expirationDate
                  ? UTCFormat.format(hold.expirationDate)
                  : "No Expiration"}
              </p>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  ) : (
    <div className="h-24 w-full flex justify-center items-center p-6 rounded-lg border border-dashed border-slate-300">
      <p className="text-sm">No holds found.</p>
    </div>
  );
}

const UTCFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "UCT",
});
