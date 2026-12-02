"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { buttonClass, callApi, inputClass } from "../_components/api";

interface Account {
  loginId: string;
  name: string;
  accountType: string;
  fines: number;
}

export function UserSearch() {
  const [query, setQuery] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // A result message goes away on the next click or keypress anywhere on the page. The listener is
  // added only after the message appears, so the click that produced it can't dismiss it.
  useEffect(() => {
    if (!notice) return;
    const dismiss = () => setNotice(null);
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", dismiss);
    };
  }, [notice]);

  async function handleDelete(account: Account) {
    setDeleting(true);
    const data = await callApi(
      `/api/librarian/accounts/${encodeURIComponent(account.loginId)}`,
      "DELETE",
    );
    setDeleting(false);
    setConfirming(null);
    if (data.ok) {
      setNotice({ ok: true, text: `Deleted ${account.name} (${account.loginId}).` });
      setRefresh((n) => n + 1);
    } else {
      setNotice({ ok: false, text: data.error ?? "Could not delete the user." });
    }
  }
  // Searches as you type (so clearing the box lists everyone again); the Search button re-runs it.
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      callApi(`/api/librarian/accounts?q=${encodeURIComponent(query)}`, "GET").then((data) => {
        if (cancelled) return;
        if (data.ok) {
          setError("");
          setAccounts(data.accounts as Account[]);
        } else {
          setError(data.error ?? "Search failed.");
          setAccounts(null);
        }
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, refresh]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRefresh((n) => n + 1);
  }

  return (
    <div className="mt-6">
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          aria-label="Search by name or login ID"
          placeholder="Search by name or login ID"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className={inputClass}
        />
        <button type="submit" className={buttonClass}>
          Search
        </button>
      </form>
      {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {notice && (
        <p
          className={`mt-3 rounded-lg p-3 text-sm ${notice.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}
        >
          {notice.text}
        </p>
      )}
      {accounts && accounts.length === 0 && (
        <p className="mt-4 text-sm text-slate-500">No users found.</p>
      )}
      {accounts && accounts.length > 0 && (
        <ul className="mt-4 divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200">
          {accounts.map((account) => (
            <li key={account.loginId} className="flex items-center gap-2 pr-3 hover:bg-blue-50">
              <Link
                href={`/AdminDash/Users/${encodeURIComponent(account.loginId)}`}
                className="flex flex-1 items-center justify-between gap-4 px-4 py-3"
              >
                <span>
                  <span className="block font-medium text-slate-800">{account.name}</span>
                  <span className="block text-sm text-slate-500">
                    {account.loginId} · {account.accountType}
                  </span>
                </span>
                <span
                  className={`shrink-0 rounded-full px-3 py-1 text-sm font-medium ${
                    account.fines > 0 ? "bg-red-100 text-red-800" : "bg-green-100 text-green-800"
                  }`}
                >
                  {account.fines > 0 ? `Owes $${account.fines.toFixed(2)}` : "No unpaid fines"}
                </span>
              </Link>
              {confirming === account.loginId ? (
                <span className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    onClick={() => void handleDelete(account)}
                    disabled={deleting}
                    className="rounded-full bg-red-600 px-3 py-1 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                  >
                    Confirm delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirming(null)}
                    className="rounded-full bg-slate-200 px-3 py-1 text-sm font-semibold text-slate-700 hover:bg-slate-300"
                  >
                    Cancel
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  aria-label={`Delete ${account.name}`}
                  title={account.fines > 0 ? "Can't delete a user with unpaid fines" : undefined}
                  disabled={account.fines > 0}
                  onClick={() => {
                    setNotice(null);
                    setConfirming(account.loginId);
                  }}
                  className="shrink-0 rounded-full border border-red-300 px-3 py-1 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Delete
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
