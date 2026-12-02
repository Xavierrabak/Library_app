import "server-only";
import { getPool, sql, withTransaction } from "./db";
import {
  COPY_STATUS,
  LOAN_PERIOD_DAYS,
  MAX_FINES_FOR_SERVICE,
  RENEW_MAX_OVERDUE_DAYS,
  resolveCopyStatus,
} from "./config";
import { parseIsoDate, todayIso } from "./validation";
import { returnCopy } from "./inventory";
import { ServiceError } from "./errors";

// Database version of the circulation rules (Person 2): borrow, renew, hold, pay a fine.
// Returning a book is done by a librarian: returnBook below looks up the copy by isbn and calls
// Person 4's returnCopy (src/lib/inventory.ts), which does the return and the overdue fine.
// Same rules and messages as circulation.js. Each function returns
// { success: true, ... } or { success: false, message }.
//
// Notes on the existing schema (no table changes needed):
//  - "renewed once" is derived: a loan whose dueDate is more than 14 days after loanDate was renewed.
//  - account.fines is DECIMAL(4,2), so payments keep cents.

export const RULES = {
  MAX_FINES: MAX_FINES_FOR_SERVICE,
  MAX_BORROWED: 2,
  MAX_HOLDS: 2,
  LOAN_DAYS: LOAN_PERIOD_DAYS,
} as const;

const BLANK = "Input cannot be blank";
const NO_BOOK = "Book is not in the library's collection";
const NOT_BORROWED = "Book is not recorded as being borrowed by that patron";

class CircError extends Error {}
function stop(message: string): never {
  throw new CircError(message);
}

export type CircResult =
  | ({ success: true } & Record<string, unknown>)
  | { success: false; message: string };

async function run(fn: () => Promise<Record<string, unknown>>): Promise<CircResult> {
  try {
    return { success: true, ...(await fn()) };
  } catch (err) {
    if (err instanceof CircError) return { success: false, message: err.message };
    throw err;
  }
}

const blank = (v: unknown) => v === undefined || v === null || String(v).trim() === "";
const clean = (v: unknown) => String(v).trim();
const cleanIsbn = (v: unknown) => clean(v).replace(/[-\s]/g, "");
const toCopyNo = (v: unknown): number | null => {
  const s = clean(v);
  return /^\d+$/.test(s) ? Number(s) : null;
};
const pickDate = (v: unknown): string => (blank(v) ? todayIso() : parseIsoDate(v));
const money = (n: number) => `$${n.toFixed(2)}`;
const round2 = (n: number) => Math.round(n * 100) / 100;

type Tx = sql.Transaction;

async function getFines(tx: Tx, loginId: string): Promise<number> {
  const r = await tx
    .request()
    .input("who", sql.VarChar(100), loginId)
    .query("SELECT fines FROM dbo.account WITH (UPDLOCK, ROWLOCK) WHERE loginID = @who");
  if (!r.recordset.length) stop("Patron not found");
  return Number(r.recordset[0].fines);
}

async function countOf(tx: Tx, table: "loan" | "hold", loginId: string): Promise<number> {
  const query =
    table === "loan"
      ? "SELECT COUNT(*) AS n FROM dbo.loan WHERE onLoanTo = @who AND returnDate IS NULL"
      : "SELECT COUNT(*) AS n FROM dbo.hold WHERE onHoldTo = @who";
  const r = await tx.request().input("who", sql.VarChar(100), loginId).query(query);
  return r.recordset[0].n as number;
}

async function hasHold(tx: Tx, bookId: number, copyNumber: number) {
  const r = await tx
    .request()
    .input("b", sql.Int, bookId)
    .input("c", sql.Int, copyNumber)
    .query("SELECT onHoldTo FROM dbo.hold WHERE bookID = @b AND copyNumber = @c");
  return (r.recordset[0]?.onHoldTo as string | undefined) ?? null;
}

async function setStatus(tx: Tx, bookId: number, copyNumber: number, status: string) {
  await tx
    .request()
    .input("b", sql.Int, bookId)
    .input("c", sql.Int, copyNumber)
    .input("status", sql.NVarChar(255), status)
    .query("UPDATE dbo.book_copy SET status = @status WHERE id = @b AND copyNumber = @c");
}

// ---------------- BORROW ----------------
export function borrowBook(loginIdIn: unknown, isbnIn: unknown, copyIn: unknown, dateIn?: unknown) {
  return run(async () => {
    if (blank(loginIdIn) || blank(isbnIn) || blank(copyIn)) stop(BLANK);
    const loginId = clean(loginIdIn);
    const isbn = cleanIsbn(isbnIn);
    const copyNo = toCopyNo(copyIn);
    const date = pickDate(dateIn);

    return withTransaction(async (tx) => {
      const fines = await getFines(tx, loginId);
      if (copyNo === null) stop(NO_BOOK);

      const found = await tx
        .request()
        .input("isbn", sql.VarChar(20), isbn)
        .input("c", sql.Int, copyNo)
        .query(
          `SELECT TOP 1 bc.id AS bookId, bc.status
           FROM dbo.book b
           JOIN dbo.book_copy bc WITH (UPDLOCK, READCOMMITTEDLOCK) ON bc.id = b.id
           WHERE b.isbn = @isbn AND bc.copyNumber = @c`,
        );
      if (!found.recordset.length) stop(NO_BOOK);
      const bookId = found.recordset[0].bookId as number;
      const status = found.recordset[0].status as string | null;
      if (status === COPY_STATUS.offShelf) stop("Book is not on a shelf");

      const active = await tx
        .request()
        .input("b", sql.Int, bookId)
        .input("c", sql.Int, copyNo)
        .query("SELECT 1 AS x FROM dbo.loan WHERE bookID = @b AND copyNumber = @c AND returnDate IS NULL");
      if (
        active.recordset.length ||
        status === COPY_STATUS.onLoan ||
        status === COPY_STATUS.onLoanAndOnHold
      ) {
        stop("Book is already borrowed");
      }

      const holder = await hasHold(tx, bookId, copyNo);
      if (holder && holder !== loginId) stop("Book is on hold by someone else");

      if (fines > RULES.MAX_FINES) stop(`Patron owes more than $${RULES.MAX_FINES}`);
      if ((await countOf(tx, "loan", loginId)) >= RULES.MAX_BORROWED) {
        stop(`Patron has already borrowed ${RULES.MAX_BORROWED} books`);
      }

      if (holder) {
        await tx
          .request()
          .input("b", sql.Int, bookId)
          .input("c", sql.Int, copyNo)
          .query("DELETE FROM dbo.hold WHERE bookID = @b AND copyNumber = @c");
      }

      // Reuse the copy's old (returned) loan row if there is one, otherwise insert a new one.
      const reuse = await tx
        .request()
        .input("b", sql.Int, bookId)
        .input("c", sql.Int, copyNo)
        .input("who", sql.VarChar(100), loginId)
        .input("d", sql.VarChar(10), date)
        .input("days", sql.Int, RULES.LOAN_DAYS)
        .query(
          `UPDATE dbo.loan SET onLoanTo = @who, loanDate = CONVERT(date, @d, 23),
                  dueDate = DATEADD(day, @days, CONVERT(date, @d, 23)), returnDate = NULL, fines = 0
           WHERE bookID = @b AND copyNumber = @c AND returnDate IS NOT NULL`,
        );
      if (!reuse.rowsAffected[0]) {
        await tx
          .request()
          .input("b", sql.Int, bookId)
          .input("c", sql.Int, copyNo)
          .input("who", sql.VarChar(100), loginId)
          .input("d", sql.VarChar(10), date)
          .input("days", sql.Int, RULES.LOAN_DAYS)
          .query(
            `INSERT INTO dbo.loan (bookID, copyNumber, onLoanTo, loanDate, dueDate, fines)
             VALUES (@b, @c, @who, CONVERT(date, @d, 23), DATEADD(day, @days, CONVERT(date, @d, 23)), 0)`,
          );
      }
      await setStatus(tx, bookId, copyNo, resolveCopyStatus(true, false));

      return {
        bookId,
        copyNumber: copyNo,
        status: COPY_STATUS.onLoan,
        loanDate: date,
        unpaidFineWarning: fines > 0 ? `Patron has unpaid fines of ${money(fines)}` : null,
      };
    });
  });
}

// ---------------- HOLD ----------------
export function holdBook(loginIdIn: unknown, isbnIn: unknown, titleIn?: unknown, dateIn?: unknown) {
  return run(async () => {
    if (blank(loginIdIn) || blank(isbnIn)) stop(BLANK);
    const loginId = clean(loginIdIn);
    const isbn = cleanIsbn(isbnIn);
    const title = blank(titleIn) ? null : clean(titleIn);
    const date = pickDate(dateIn);

    return withTransaction(async (tx) => {
      const fines = await getFines(tx, loginId);

      const copies = await tx
        .request()
        .input("isbn", sql.VarChar(20), isbn)
        .input("title", sql.NVarChar(255), title)
        .query(
          `SELECT bc.id AS bookId, bc.copyNumber, bc.status
           FROM dbo.book b
           JOIN dbo.book_copy bc WITH (UPDLOCK, READCOMMITTEDLOCK) ON bc.id = b.id
           WHERE b.isbn = @isbn AND (@title IS NULL OR b.title = @title)
           ORDER BY bc.copyNumber`,
        );
      if (!copies.recordset.length) stop(NO_BOOK);

      // The system picks the copy: a borrowed copy that has no hold yet.
      const target = copies.recordset.find((c) => c.status === COPY_STATUS.onLoan);
      if (!target) {
        const allHeld = copies.recordset.some((c) => c.status === COPY_STATUS.onLoanAndOnHold);
        const offShelfOnly =
          copies.recordset.length > 0 &&
          copies.recordset.every((c) => c.status === COPY_STATUS.offShelf);
        stop(
          allHeld
            ? "Every borrowed copy of this book already has a hold"
            : offShelfOnly
              ? "Book is not on a shelf"
              : "Book is on the shelf",
        );
      }
      const bookId = target.bookId as number;
      const copyNumber = target.copyNumber as number;

      const same = await tx
        .request()
        .input("who", sql.VarChar(100), loginId)
        .input("isbn", sql.VarChar(20), isbn)
        .query(
          `SELECT
             (SELECT COUNT(*) FROM dbo.loan l JOIN dbo.book b ON b.id = l.bookID
               WHERE l.onLoanTo = @who AND l.returnDate IS NULL AND b.isbn = @isbn) AS loans,
             (SELECT COUNT(*) FROM dbo.hold h JOIN dbo.book b ON b.id = h.bookID
               WHERE h.onHoldTo = @who AND b.isbn = @isbn) AS holds`,
        );
      if (same.recordset[0].loans > 0) {
        stop("Patron has borrowed and not yet returned a book with the same isbn");
      }
      if (same.recordset[0].holds > 0) {
        stop("Patron has already put on hold a book with the same isbn");
      }
      if ((await countOf(tx, "loan", loginId)) >= RULES.MAX_BORROWED) {
        stop(`Patron has already borrowed ${RULES.MAX_BORROWED} books`);
      }
      if (fines > RULES.MAX_FINES) stop(`Patron owes more than $${RULES.MAX_FINES}`);
      if ((await countOf(tx, "hold", loginId)) >= RULES.MAX_HOLDS) {
        stop(`Patron cannot have more than ${RULES.MAX_HOLDS} books on hold`);
      }

      await tx
        .request()
        .input("b", sql.Int, bookId)
        .input("c", sql.Int, copyNumber)
        .input("who", sql.VarChar(100), loginId)
        .input("d", sql.VarChar(10), date)
        .query(
          "INSERT INTO dbo.hold (bookID, copyNumber, onHoldTo, holdDate) VALUES (@b, @c, @who, CONVERT(date, @d, 23))",
        );
      await setStatus(tx, bookId, copyNumber, resolveCopyStatus(true, true));

      return {
        bookId,
        assignedCopyNumber: copyNumber,
        status: COPY_STATUS.onLoanAndOnHold,
        holdDate: date,
      };
    });
  });
}

// Finds the patron's open loan for isbn + copy number.
const OPEN_LOAN_SQL = `
  FROM dbo.loan l WITH (UPDLOCK, READCOMMITTEDLOCK)
  JOIN dbo.book b ON b.id = l.bookID
  WHERE b.isbn = @isbn AND l.copyNumber = @c AND l.onLoanTo = @who AND l.returnDate IS NULL`;

// ---------------- RENEW ----------------
// One renewal per loan. Refused when the book is on hold, was already renewed, is more than
// RENEW_MAX_OVERDUE_DAYS past due, or the patron owes more than MAX_FINES. A successful renewal
// removes the fine charged on that loan.
export function renewBook(loginIdIn: unknown, isbnIn: unknown, copyIn: unknown, dateIn?: unknown) {
  return run(async () => {
    if (blank(loginIdIn) || blank(isbnIn) || blank(copyIn)) stop(BLANK);
    const loginId = clean(loginIdIn);
    const isbn = cleanIsbn(isbnIn);
    const copyNo = toCopyNo(copyIn);
    const today = pickDate(dateIn);

    return withTransaction(async (tx) => {
      const accountFines = await getFines(tx, loginId);
      if (copyNo === null) stop(NOT_BORROWED);

      const loan = await tx
        .request()
        .input("isbn", sql.VarChar(20), isbn)
        .input("c", sql.Int, copyNo)
        .input("who", sql.VarChar(100), loginId)
        .input("today", sql.VarChar(10), today)
        .query(
          `SELECT TOP 1 l.bookID, DATEDIFF(day, l.loanDate, l.dueDate) AS span,
                  DATEDIFF(day, l.dueDate, CONVERT(date, @today, 23)) AS daysOverdue,
                  CAST(ISNULL(l.fines, 0) - ISNULL(l.finesPaid, 0) AS decimal(6, 2)) AS loanOwed ${OPEN_LOAN_SQL}`,
        );
      if (!loan.recordset.length) stop(NOT_BORROWED);
      const bookId = loan.recordset[0].bookID as number;
      const span = loan.recordset[0].span as number | null;
      const daysOverdue = loan.recordset[0].daysOverdue as number;
      const loanOwed = Math.max(0, Number(loan.recordset[0].loanOwed));

      if ((await hasHold(tx, bookId, copyNo)) !== null) stop("Cannot renew: book is on hold");
      if (span !== null && span > RULES.LOAN_DAYS) stop("Book has already been renewed once");
      if (daysOverdue > RENEW_MAX_OVERDUE_DAYS) {
        stop(`Cannot renew: more than ${RENEW_MAX_OVERDUE_DAYS} days past due`);
      }
      if (accountFines > RULES.MAX_FINES) {
        stop(`Cannot renew: you owe more than $${RULES.MAX_FINES}. Pay your fine first`);
      }

      const finesRemoved = Math.min(loanOwed, accountFines);
      await tx
        .request()
        .input("b", sql.Int, bookId)
        .input("c", sql.Int, copyNo)
        .input("days", sql.Int, RULES.LOAN_DAYS)
        .query(
          "UPDATE dbo.loan SET dueDate = DATEADD(day, @days, dueDate), fines = 0, finesPaid = 0 WHERE bookID = @b AND copyNumber = @c AND returnDate IS NULL",
        );
      const remainingFines = round2(accountFines - finesRemoved);
      if (finesRemoved > 0) {
        await tx
          .request()
          .input("who", sql.VarChar(100), loginId)
          .input("fines", sql.Decimal(9, 2), remainingFines)
          .query("UPDATE dbo.account SET fines = @fines WHERE loginID = @who");
      }
      const due = await tx
        .request()
        .input("b", sql.Int, bookId)
        .input("c", sql.Int, copyNo)
        .query(
          "SELECT CONVERT(varchar(10), dueDate, 23) AS dueDate FROM dbo.loan WHERE bookID = @b AND copyNumber = @c AND returnDate IS NULL",
        );
      return {
        bookId,
        copyNumber: copyNo,
        newDueDate: due.recordset[0]?.dueDate ?? null,
        finesRemoved,
        remainingFines,
      };
    });
  });
}

// ---------------- RETURN (librarian) ----------------
// Finds the copy by isbn + copy number, then hands off to returnCopy (librarians only).
export async function returnBook(librarianIn: unknown, isbnIn: unknown, copyIn: unknown, dateIn?: unknown) {
  try {
    if (blank(librarianIn) || blank(isbnIn) || blank(copyIn)) stop(BLANK);
    const isbn = cleanIsbn(isbnIn);
    const copyNo = toCopyNo(copyIn);
    if (copyNo === null) stop(NO_BOOK);

    const pool = await getPool();
    const found = await pool
      .request()
      .input("isbn", sql.VarChar(20), isbn)
      .input("c", sql.Int, copyNo)
      .query(
        `SELECT TOP 1 bc.id AS bookId FROM dbo.book b
         JOIN dbo.book_copy bc ON bc.id = b.id
         WHERE b.isbn = @isbn AND bc.copyNumber = @c`,
      );
    if (!found.recordset.length) stop(NO_BOOK);
    const bookId = found.recordset[0].bookId as number;

    const out = await returnCopy(clean(librarianIn), {
      bookId,
      copyNumber: copyNo,
      returnDate: blank(dateIn) ? undefined : clean(dateIn),
    });
    return { success: true, ...out } as CircResult;
  } catch (err) {
    if (err instanceof CircError || err instanceof ServiceError) {
      return { success: false, message: err.message } as CircResult;
    }
    throw err;
  }
}

// ---------------- FINE BALANCE / PAY ----------------
export function getFineBalance(loginIdIn: unknown) {
  return run(async () => {
    if (blank(loginIdIn)) stop(BLANK);
    return withTransaction(async (tx) => ({ fines: await getFines(tx, clean(loginIdIn)) }));
  });
}

// Pays down the patron's fines. With a loan (isbn + copy number) the payment is applied to that
// loan: it can't exceed what is still owed on it, and both the loan and the account balance drop.
export function payFine(loginIdIn: unknown, amountIn: unknown, isbnIn?: unknown, copyIn?: unknown) {
  return run(async () => {
    if (blank(loginIdIn)) stop(BLANK);
    if (blank(amountIn)) stop("Enter a payment amount");
    const text = clean(amountIn);
    if (!/^\d+(\.\d{1,2})?$/.test(text) || Number(text) <= 0) {
      stop("Payment must be a positive dollar amount");
    }
    const paid = Number(text);
    const loginId = clean(loginIdIn);
    const forLoan = !blank(isbnIn) || !blank(copyIn);

    return withTransaction(async (tx) => {
      const fines = await getFines(tx, loginId);

      if (forLoan) {
        const copyNo = toCopyNo(copyIn);
        if (blank(isbnIn) || copyNo === null) stop(NOT_BORROWED);
        const loan = await tx
          .request()
          .input("isbn", sql.VarChar(20), cleanIsbn(isbnIn))
          .input("c", sql.Int, copyNo)
          .input("who", sql.VarChar(100), loginId)
          .query(
            `SELECT TOP 1 l.bookID, CAST(ISNULL(l.fines, 0) - ISNULL(l.finesPaid, 0) AS decimal(6, 2)) AS owed
             ${OPEN_LOAN_SQL}`,
          );
        if (!loan.recordset.length) stop(NOT_BORROWED);
        // The account balance can be lower than the loan's own balance (e.g. paid at the account level).
        const limit = Math.min(Math.max(0, Number(loan.recordset[0].owed)), fines);
        if (limit <= 0) stop("Nothing is owed on this book");
        if (paid > limit) stop(`You only owe ${money(limit)} on this book`);

        const remaining = round2(fines - paid);
        await tx
          .request()
          .input("b", sql.Int, loan.recordset[0].bookID as number)
          .input("c", sql.Int, copyNo)
          .input("paid", sql.Decimal(6, 2), paid)
          .query(
            "UPDATE dbo.loan SET finesPaid = ISNULL(finesPaid, 0) + @paid WHERE bookID = @b AND copyNumber = @c AND returnDate IS NULL",
          );
        await tx
          .request()
          .input("who", sql.VarChar(100), loginId)
          .input("fines", sql.Decimal(9, 2), remaining)
          .query("UPDATE dbo.account SET fines = @fines WHERE loginID = @who");
        return {
          amountApplied: paid,
          donation: 0,
          remainingFines: remaining,
          remainingOnLoan: round2(limit - paid),
        };
      }

      const remaining = Math.max(0, round2(fines - paid));
      await tx
        .request()
        .input("who", sql.VarChar(100), loginId)
        .input("fines", sql.Decimal(9, 2), remaining)
        .query("UPDATE dbo.account SET fines = @fines WHERE loginID = @who");
      return {
        amountApplied: round2(fines - remaining),
        donation: Math.max(0, round2(paid - fines)),
        remainingFines: remaining,
      };
    });
  });
}

// ---------------- VIEWS FOR THE LIVE PAGE ----------------
export async function getPatronView(loginId: string) {
  const pool = await getPool();
  const acct = await pool
    .request()
    .input("who", sql.VarChar(100), loginId)
    .query("SELECT loginID, name, fines FROM dbo.account WHERE loginID = @who");
  if (!acct.recordset.length) return null;
  const loans = await pool
    .request()
    .input("who", sql.VarChar(100), loginId)
    .query(
      `SELECT b.isbn, b.title, l.copyNumber, CONVERT(varchar(10), l.loanDate, 23) AS loanDate,
              CONVERT(varchar(10), l.dueDate, 23) AS dueDate
       FROM dbo.loan l JOIN dbo.book b ON b.id = l.bookID
       WHERE l.onLoanTo = @who AND l.returnDate IS NULL ORDER BY l.dueDate`,
    );
  const holds = await pool
    .request()
    .input("who", sql.VarChar(100), loginId)
    .query(
      `SELECT b.isbn, b.title, h.copyNumber, CONVERT(varchar(10), h.holdDate, 23) AS holdDate,
              CONVERT(varchar(10), h.expirationDate, 23) AS expirationDate
       FROM dbo.hold h JOIN dbo.book b ON b.id = h.bookID
       WHERE h.onHoldTo = @who ORDER BY h.holdDate`,
    );
  return {
    loginId: acct.recordset[0].loginID as string,
    name: acct.recordset[0].name as string,
    fines: Number(acct.recordset[0].fines),
    loans: loans.recordset,
    holds: holds.recordset,
  };
}

export async function listCopies(title?: string) {
  const pool = await getPool();
  const request = pool.request();
  if (title) request.input("title", sql.NVarChar(255), title);
  // Every copy (optionally of one title), so callers never miss a book past an arbitrary row limit.
  const r = await request.query(
    `SELECT b.isbn, b.title, bc.copyNumber, bc.status
     FROM dbo.book b JOIN dbo.book_copy bc ON bc.id = b.id
     ${title ? "WHERE b.title = @title" : ""}
     ORDER BY b.title, bc.copyNumber`,
  );
  return r.recordset;
}
