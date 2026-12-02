"use client";

import { FormEvent, useEffect, useState } from "react";
import { buttonClass, callApi, inputClass } from "../../_components/api";

interface Account {
  loginId: string;
  name: string;
  address: string;
  fines: number;
  accountType: string;
}

export function EditUserForm({ loginId }: { loginId: string }) {
  const url = `/api/librarian/accounts/${encodeURIComponent(loginId)}`;
  const [account, setAccount] = useState<Account | null>(null);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [fines, setFines] = useState("0");
  const [accountType, setAccountType] = useState("patron");
  const [password, setPassword] = useState("");
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  function fill(a: Account) {
    setAccount(a);
    setName(a.name);
    setAddress(a.address);
    setFines(String(a.fines));
    setAccountType(a.accountType);
  }

  useEffect(() => {
    let cancelled = false;
    callApi(url, "GET").then((data) => {
      if (cancelled) return;
      if (!data.ok) setLoadError(data.error ?? "Could not load this user.");
      else fill(data.account as Account);
    });
    return () => {
      cancelled = true;
    };
  }, [url]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const data = await callApi(url, "PATCH", { name, address, fines, accountType, password });
    setBusy(false);
    if (!data.ok) {
      setMessage({ ok: false, text: data.error ?? "Could not save changes." });
      return;
    }
    fill(data.account as Account);
    setPassword("");
    setMessage({ ok: true, text: "Changes saved." });
  }

  if (loadError) {
    return <p className="mt-6 rounded-lg bg-red-50 p-4 text-sm text-red-800">{loadError}</p>;
  }
  if (!account) return <p className="mt-6 text-slate-500">Loading…</p>;

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-4">
      <Field id="login-id" label="Login ID (can't be changed)">
        <input id="login-id" value={account.loginId} disabled className={`${inputClass} bg-slate-100`} />
      </Field>
      <Field id="full-name" label="Full name">
        <input id="full-name" value={name} onChange={(e) => setName(e.target.value)} required className={inputClass} />
      </Field>
      <Field id="address" label="Address">
        <input id="address" value={address} onChange={(e) => setAddress(e.target.value)} required className={inputClass} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="account-type" label="Account type">
          <select id="account-type" value={accountType} onChange={(e) => setAccountType(e.target.value)} className={inputClass}>
            <option value="patron">Patron</option>
            <option value="librarian">Librarian</option>
          </select>
        </Field>
        <Field id="fines" label="Unpaid fines ($)">
          <input
            id="fines"
            type="number"
            min="0"
            max={account.fines}
            step="0.01"
            value={fines}
            onChange={(e) => setFines(e.target.value)}
            disabled={account.fines === 0}
            required
            className={`${inputClass} ${account.fines === 0 ? "bg-slate-100" : ""}`}
          />
          <p className="mt-1 text-xs text-slate-500">
            {account.fines === 0 ? (
              "No fines owed."
            ) : (
              <>
                Currently ${account.fines.toFixed(2)}. You can lower or clear a fine, but not raise
                it.{" "}
                <button
                  type="button"
                  onClick={() => setFines("0")}
                  className="cursor-pointer font-semibold text-blue-600 hover:underline"
                >
                  Clear fine
                </button>
              </>
            )}
          </p>
        </Field>
      </div>
      <Field id="password" label="New password (leave blank to keep the current one)">
        <input
          id="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
          className={inputClass}
        />
      </Field>
      <button type="submit" disabled={busy} className={`w-full ${buttonClass}`}>
        Save changes
      </button>
      {message && (
        <p className={`rounded-lg p-4 text-sm ${message.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>
          {message.text}
        </p>
      )}
    </form>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-medium text-slate-700">
        {label}
      </label>
      {children}
    </div>
  );
}
