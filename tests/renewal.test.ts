import { afterAll, describe, expect, it } from "vitest";
import { payFine, renewBook } from "@/lib/circulationDb";
import { getPool, sql } from "@/lib/db";
import { runNextDay } from "@/lib/nextDay";
import {
  accountFines,
  addCopyRow,
  addDays,
  cleanup,
  createAccount,
  createBook,
  createLoan,
  createShelf,
  getLoan,
  uniqueProcessingDate,
} from "./helpers";

afterAll(cleanup);

const TODAY = "2026-12-01";

// A patron with one open loan that is due `dueOffset` days from `asOf` (negative = overdue).
async function patronWithLoan(opts: {
  dueOffset: number;
  loanFine?: number;
  finesPaid?: number;
  accountFine?: number;
  asOf?: string;
}) {
  const patron = await createAccount("patron");
  const shelf = await createShelf(50);
  const book = await createBook();
  const copyNumber = await addCopyRow(book.id, shelf, "onLoan");
  const dueDate = addDays(opts.asOf ?? TODAY, opts.dueOffset);
  await createLoan({
    bookId: book.id,
    copyNumber,
    patron,
    loanDate: addDays(dueDate, -14),
    dueDate,
  });
  const pool = await getPool();
  await pool
    .request()
    .input("b", sql.Int, book.id)
    .input("c", sql.Int, copyNumber)
    .input("loanFine", sql.Decimal(6, 2), opts.loanFine ?? 0)
    .input("finesPaid", sql.Decimal(6, 2), opts.finesPaid ?? 0)
    .input("p", sql.VarChar(100), patron)
    .input("accountFine", sql.Decimal(6, 2), opts.accountFine ?? 0)
    .query(
      `UPDATE dbo.loan SET fines = @loanFine, finesPaid = @finesPaid WHERE bookID = @b AND copyNumber = @c;
       UPDATE dbo.account SET fines = @accountFine WHERE loginID = @p;`,
    );
  return { patron, isbn: book.isbn, bookId: book.id, copyNumber, dueDate };
}

async function finesPaid(bookId: number, copyNumber: number): Promise<number> {
  const pool = await getPool();
  const r = await pool
    .request()
    .input("b", sql.Int, bookId)
    .input("c", sql.Int, copyNumber)
    .query("SELECT CAST(finesPaid AS float) AS paid FROM dbo.loan WHERE bookID = @b AND copyNumber = @c");
  return r.recordset[0].paid;
}

describe("Renewing a loan", () => {
  it("removes the fine when the loan is up to 14 days overdue and the patron owes $5 or less", async () => {
    const t = await patronWithLoan({ dueOffset: -3, loanFine: 3, accountFine: 3 });

    const result = await renewBook(t.patron, t.isbn, t.copyNumber, TODAY);

    expect(result).toMatchObject({ success: true, finesRemoved: 3, remainingFines: 0 });
    expect(await accountFines(t.patron)).toBe(0);
    expect(await getLoan(t.bookId, t.copyNumber)).toMatchObject({
      fines: 0,
      dueDate: addDays(t.dueDate, 14),
    });
  });

  it("is still allowed exactly 14 days overdue but refused at 15", async () => {
    const ok = await patronWithLoan({ dueOffset: -14 });
    expect(await renewBook(ok.patron, ok.isbn, ok.copyNumber, TODAY)).toMatchObject({ success: true });

    const late = await patronWithLoan({ dueOffset: -15 });
    expect(await renewBook(late.patron, late.isbn, late.copyNumber, TODAY)).toEqual({
      success: false,
      message: "Cannot renew: more than 14 days past due",
    });
    expect((await getLoan(late.bookId, late.copyNumber))?.dueDate).toBe(late.dueDate);
  });

  it("is refused when the patron owes more than $5, and nothing changes", async () => {
    const t = await patronWithLoan({ dueOffset: -3, loanFine: 6, accountFine: 6 });

    const result = await renewBook(t.patron, t.isbn, t.copyNumber, TODAY);

    expect(result).toMatchObject({ success: false });
    expect(await accountFines(t.patron)).toBe(6);
    expect(await getLoan(t.bookId, t.copyNumber)).toMatchObject({ fines: 6, dueDate: t.dueDate });
  });

  it("still allows only one renewal", async () => {
    const t = await patronWithLoan({ dueOffset: 5 });

    expect(await renewBook(t.patron, t.isbn, t.copyNumber, TODAY)).toMatchObject({ success: true });
    expect(await renewBook(t.patron, t.isbn, t.copyNumber, TODAY)).toEqual({
      success: false,
      message: "Book has already been renewed once",
    });
  });

  it("removes only what is still owed after a partial payment", async () => {
    const t = await patronWithLoan({ dueOffset: -4, loanFine: 4, finesPaid: 1, accountFine: 3 });

    const result = await renewBook(t.patron, t.isbn, t.copyNumber, TODAY);

    expect(result).toMatchObject({ success: true, finesRemoved: 3, remainingFines: 0 });
    expect(await accountFines(t.patron)).toBe(0);
    expect(await getLoan(t.bookId, t.copyNumber)).toMatchObject({ fines: 0 });
    expect(await finesPaid(t.bookId, t.copyNumber)).toBe(0);
  });
});

describe("Paying a fine toward a loan", () => {
  it("lowers both the loan's balance and the account total, leaving the charged fine alone", async () => {
    const t = await patronWithLoan({ dueOffset: -16, loanFine: 16, accountFine: 16 });

    const result = await payFine(t.patron, "5.50", t.isbn, t.copyNumber);

    expect(result).toMatchObject({
      success: true,
      amountApplied: 5.5,
      remainingFines: 10.5,
      remainingOnLoan: 10.5,
    });
    expect(await accountFines(t.patron)).toBe(10.5);
    expect(await finesPaid(t.bookId, t.copyNumber)).toBe(5.5);
    expect((await getLoan(t.bookId, t.copyNumber))?.fines).toBe(16);
  });

  it("cannot pay more than is owed on that loan", async () => {
    const t = await patronWithLoan({ dueOffset: -4, loanFine: 4, finesPaid: 1, accountFine: 9 });

    expect(await payFine(t.patron, "3.01", t.isbn, t.copyNumber)).toEqual({
      success: false,
      message: "You only owe $3.00 on this book",
    });
    expect(await accountFines(t.patron)).toBe(9);
    expect(await finesPaid(t.bookId, t.copyNumber)).toBe(1);

    expect(await payFine(t.patron, "3.00", t.isbn, t.copyNumber)).toMatchObject({
      success: true,
      remainingFines: 6,
      remainingOnLoan: 0,
    });
    expect(await payFine(t.patron, "1.00", t.isbn, t.copyNumber)).toEqual({
      success: false,
      message: "Nothing is owed on this book",
    });
  });

  it("only works on the patron's own open loans", async () => {
    const t = await patronWithLoan({ dueOffset: -4, loanFine: 4, accountFine: 4 });
    const other = await createAccount("patron");

    expect(await payFine(other, "1.00", t.isbn, t.copyNumber)).toMatchObject({ success: false });
    expect(await finesPaid(t.bookId, t.copyNumber)).toBe(0);
  });

  it("is not charged again by Next-day processing, which keeps adding new overdue days", async () => {
    const librarian = await createAccount("librarian");
    const day = uniqueProcessingDate();
    const t = await patronWithLoan({ asOf: day, dueOffset: -4, loanFine: 4, finesPaid: 3, accountFine: 1 });
    const only = { restrictToBookIds: [t.bookId] };

    await runNextDay(librarian, day, only);
    expect(await accountFines(t.patron)).toBe(1);
    expect(await getLoan(t.bookId, t.copyNumber)).toMatchObject({ fines: 4 });

    await runNextDay(librarian, addDays(day, 1), only);
    expect(await accountFines(t.patron)).toBe(2);
    expect(await getLoan(t.bookId, t.copyNumber)).toMatchObject({ fines: 5 });
    expect(await finesPaid(t.bookId, t.copyNumber)).toBe(3);
  });
});
