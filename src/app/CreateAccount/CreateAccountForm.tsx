"use client";

import { FormEvent, useState } from "react";
import { buttonClass, callApi, inputClass } from "../AdminDash/_components/api";

export function CreateAccountForm() {
  const [loginId, setLoginId] = useState("");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [password, setPassword] = useState("");
  const [accountType, setAccountType] = useState("patron");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const data = await callApi("/api/librarian/accounts", "POST", {
      loginId,
      name,
      address,
      password,
      accountType,
    });
    setBusy(false);
    if (!data.ok) {
      setMessage({ ok: false, text: data.error ?? "Could not create the account." });
      return;
    }
    const account = data.account as { loginId: string; accountType: string };
    setMessage({ ok: true, text: `Created ${account.accountType} account "${account.loginId}".` });
    setLoginId("");
    setName("");
    setAddress("");
    setPassword("");
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-4">
      <Field id="account-type" label="Account type">
        <select
          id="account-type"
          value={accountType}
          onChange={(event) => setAccountType(event.target.value)}
          className={inputClass}
        >
          <option value="patron">Patron</option>
          <option value="librarian">Librarian</option>
        </select>
      </Field>
      <Field id="login-id" label="Login ID">
        <input
          id="login-id"
          value={loginId}
          onChange={(event) => setLoginId(event.target.value)}
          autoComplete="off"
          required
          className={inputClass}
        />
      </Field>
      <Field id="full-name" label="Full name">
        <input
          id="full-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoComplete="off"
          required
          className={inputClass}
        />
      </Field>
      <Field id="address" label="Address">
        <input
          id="address"
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          autoComplete="off"
          required
          className={inputClass}
        />
      </Field>
      <Field id="password" label="Password (at least 8 characters)">
        <input
          id="password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="new-password"
          required
          className={inputClass}
        />
      </Field>
      <button type="submit" disabled={busy} className={`w-full ${buttonClass}`}>
        Create account
      </button>
      {message && (
        <p
          className={`rounded-lg p-4 text-sm ${message.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}
        >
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
