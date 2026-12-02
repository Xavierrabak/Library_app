import "server-only";
import { getPool, sql } from "./db";
import { requireLibrarian } from "./auth";
import { todayIso } from "./validation";

export interface ActiveLoan {
  bookId: number;
  copyNumber: number;
  title: string;
  isbn: string | null;
  patronId: string;
  patronName: string;
  loanDate: string | null;
  dueDate: string | null;
  daysOverdue: number;
}

// Books currently checked out (not yet returned), matched on title, ISBN, or the patron's name or login ID.
// An empty query lists the loans that are due soonest.
export async function listActiveLoans(actor: string | null, query: string): Promise<ActiveLoan[]> {
  await requireLibrarian(actor);
  const like = `%${query.trim().replace(/[\\%_[]/g, (c) => `\\${c}`)}%`;
  const pool = await getPool();
  const result = await pool
    .request()
    .input("like", sql.NVarChar(300), like)
    .input("today", sql.VarChar(10), todayIso())
    .query(
      `SELECT TOP 50 l.bookID, l.copyNumber, b.title, b.isbn, l.onLoanTo, a.name,
              CONVERT(varchar(10), l.loanDate, 23) AS loanDate,
              CONVERT(varchar(10), l.dueDate, 23) AS dueDate,
              CASE WHEN l.dueDate < CONVERT(date, @today, 23)
                   THEN DATEDIFF(day, l.dueDate, CONVERT(date, @today, 23)) ELSE 0 END AS daysOverdue
       FROM dbo.loan l
       JOIN dbo.book b ON b.id = l.bookID
       JOIN dbo.account a ON a.loginID = l.onLoanTo
       WHERE l.returnDate IS NULL
         AND (b.title LIKE @like ESCAPE '\\' OR b.isbn LIKE @like ESCAPE '\\'
              OR l.onLoanTo LIKE @like ESCAPE '\\' OR a.name LIKE @like ESCAPE '\\')
       ORDER BY l.dueDate, b.title, l.copyNumber`,
    );
  return result.recordset.map((r) => ({
    bookId: r.bookID,
    copyNumber: r.copyNumber,
    title: r.title,
    isbn: r.isbn?.trim() ?? null,
    patronId: r.onLoanTo,
    patronName: r.name,
    loanDate: r.loanDate,
    dueDate: r.dueDate,
    daysOverdue: r.daysOverdue,
  }));
}
