import type { AccountInfo } from "@/lib/reports";

export function AccountTable(props: { accountInfo?: AccountInfo }) {
  return props.accountInfo ? (
    <>
      <div className="grid grid-cols-2 content-start text-start gap-6">
        <div>
          <h2 className="font-bold">Login ID</h2>
          <p className="text-sm">{props.accountInfo.loginId}</p>
        </div>
        <div>
          <h2 className="font-bold">Name</h2>
          <p className="text-sm">{props.accountInfo.name}</p>
        </div>
        <div>
          <h2 className="font-bold">Address</h2>
          <p className="text-sm">{props.accountInfo.address}</p>
        </div>
        <div>
          <h2 className="font-bold">Fines</h2>
          <p className="text-sm">${props.accountInfo.fines}</p>
        </div>
      </div>
    </>
  ) : (
    <div className="h-24 w-full flex justify-center items-center p-6 rounded-lg border border-dashed border-slate-300">
      <p className="text-sm">No Account Info.</p>
    </div>
  );
}
