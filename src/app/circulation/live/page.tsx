"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";

const box: React.CSSProperties = { border: "1px solid #888", borderRadius: 8, padding: 12, marginBottom: 16 };
const inp: React.CSSProperties = { padding: 6, marginRight: 8, marginBottom: 8 };
const btn: React.CSSProperties = { padding: "6px 12px", marginRight: 8, marginBottom: 8, cursor: "pointer" };
const cell: React.CSSProperties = { border: "1px solid #888", padding: "4px 8px", textAlign: "left" };

function Table({ rows, cols }: { rows: any[]; cols: string[] }) {
  return (
    <table style={{ borderCollapse: "collapse", width: "100%" }}>
      <thead>
        <tr>{cols.map((c) => <th key={c} style={cell}>{c}</th>)}</tr>
      </thead>
      <tbody>
        {rows.length === 0 ? (
          <tr><td style={cell} colSpan={cols.length}>none</td></tr>
        ) : (
          rows.map((r, i) => (
            <tr key={i}>{cols.map((c) => <td key={c} style={cell}>{String(r[c] ?? "—")}</td>)}</tr>
          ))
        )}
      </tbody>
    </table>
  );
}

export default function LiveCirculationPage() {
  const [loginId, setLoginId] = useState("");
  const [isbn, setIsbn] = useState("");
  const [copyNumber, setCopyNumber] = useState("1");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("1.00");
  const [date, setDate] = useState("");
  const [patron, setPatron] = useState<any>(null);
  const [copies, setCopies] = useState<any[]>([]);
  const [result, setResult] = useState<any>(null);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch(`/api/circulation/live?loginId=${encodeURIComponent(loginId)}`);
      if (!r.ok) return;
      const data = await r.json();
      setPatron(data.patron);
      setCopies(data.copies ?? []);
    } catch {
      // ignore a failed refresh; the next action refreshes again
    }
  }, [loginId]);

  useEffect(() => {
    const t = setTimeout(refresh, 0);
    return () => clearTimeout(t);
  }, [refresh]);

  async function act(action: string) {
    const r = await fetch("/api/circulation/live", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, loginId, isbn, copyNumber, title, amount, date: date || undefined }),
    });
    const data = await r.json();
    setResult(data.result);
    if (data.patron !== undefined) setPatron(data.patron);
    await refresh();
  }

  return (
    <main style={{ maxWidth: 900, margin: "0 auto", padding: 16, fontFamily: "sans-serif" }}>
      <h1>Circulation (real database)</h1>
      <p style={{ color: "crimson" }}>This writes to the shared team database. Use your own test patron.</p>

      <section style={box}>
        <input style={inp} placeholder="login id" value={loginId} onChange={(e) => setLoginId(e.target.value)} />
        <input style={inp} placeholder="isbn (13 digits)" value={isbn} onChange={(e) => setIsbn(e.target.value)} />
        <input style={inp} placeholder="copy #" value={copyNumber} onChange={(e) => setCopyNumber(e.target.value)} />
        <input style={inp} placeholder="title (hold)" value={title} onChange={(e) => setTitle(e.target.value)} />
        <input style={inp} placeholder="payment $" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <input style={inp} placeholder="pretend date YYYY-MM-DD (optional)" value={date} onChange={(e) => setDate(e.target.value)} />
        <div>
          <button style={btn} onClick={() => act("borrow")}>Borrow</button>
          <button style={btn} onClick={() => act("renew")}>Renew</button>
          <button style={btn} onClick={() => act("hold")}>Hold</button>
          <button style={btn} onClick={() => act("pay")}>Pay fine</button>
          <button style={btn} onClick={() => act("return")}>Return (librarian)</button>
          <button style={btn} onClick={() => act("balance")}>Show balance</button>
        </div>
      </section>

      <section style={box}>
        <h3>Last result</h3>
        <pre style={{ whiteSpace: "pre-wrap", color: result?.success === false ? "crimson" : "green" }}>
          {result ? (result.success === false ? `Error: ${result.message}` : "Success\n" + JSON.stringify(result, null, 2)) : "—"}
        </pre>
      </section>

      <section style={box}>
        <h3>Patron {patron ? `${patron.loginId} (${patron.name}) · fines $${Number(patron.fines).toFixed(2)}` : "(enter a login id)"}</h3>
        <h4>Borrowed</h4>
        <Table rows={patron?.loans ?? []} cols={["isbn", "title", "copyNumber", "loanDate", "dueDate"]} />
        <h4>Holds</h4>
        <Table rows={patron?.holds ?? []} cols={["isbn", "title", "copyNumber", "holdDate", "expirationDate"]} />
      </section>

      <section style={box}>
        <h3>Books (first 50)</h3>
        <Table rows={copies} cols={["isbn", "title", "copyNumber", "status"]} />
      </section>
    </main>
  );
}
