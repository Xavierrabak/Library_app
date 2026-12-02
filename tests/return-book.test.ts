import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listActiveLoans } from "@/lib/loans";
import { returnCopy } from "@/lib/inventory";
import { getPool, sql } from "@/lib/db";
import {
  accountFines,
  addCopyRow,
  cleanup,
  createAccount,
  createBook,
  createLoan,
  createShelf,
  getCopy,
  getLoan,
} from "./helpers";

let librarian: string;
let patron: string;
let shelf: number;

beforeAll(async () => {
  librarian = await createAccount("librarian");
  patron = await createAccount("patron");
  shelf = await createShelf(50);
});

afterAll(cleanup);

async function loanedBook(dueDate: string, returnDate: string | null = null) {
  const book = await createBook();
  const copy = await addCopyRow(book.id, shelf, "onLoan");
  await createLoan({ bookId: book.id, copyNumber: copy, patron, loanDate: "2000-01-01", dueDate, returnDate });
  return { book, copy };
}

describe("Active loans (return a book)", () => {
  it("finds checked-out books by ISBN or patron login ID and reports days overdue", async () => {
    const { book, copy } = await loanedBook("2000-01-15");

    const byIsbn = await listActiveLoans(librarian, book.isbn);
    const byPatron = await listActiveLoans(librarian, patron);

    expect(byIsbn).toHaveLength(1);
    expect(byIsbn[0]).toMatchObject({ bookId: book.id, copyNumber: copy, patronId: patron, dueDate: "2000-01-15" });
    expect(byIsbn[0].daysOverdue).toBeGreaterThan(1000);
    expect(byPatron.map((l) => l.bookId)).toContain(book.id);
  });

  it("reports zero days overdue for a loan that isn't due yet", async () => {
    const { book } = await loanedBook("2099-01-15");

    const [loan] = await listActiveLoans(librarian, book.isbn);

    expect(loan.daysOverdue).toBe(0);
  });

  it("leaves out books that were already returned and books never loaned", async () => {
    const returned = await loanedBook("2000-01-15", "2000-01-10");
    const never = await createBook();

    expect(await listActiveLoans(librarian, returned.book.isbn)).toEqual([]);
    expect(await listActiveLoans(librarian, never.isbn)).toEqual([]);
  });

  it("drops a loan from the list once it is marked returned, and puts the copy back on the shelf", async () => {
    const { book, copy } = await loanedBook("2000-01-15");

    await returnCopy(librarian, { bookId: book.id, copyNumber: copy });

    expect(await listActiveLoans(librarian, book.isbn)).toEqual([]);
    expect((await getCopy(book.id, copy))?.status).toBe("onShelf");
    expect((await getLoan(book.id, copy))?.returnDate).not.toBeNull();
  });

  it("keeps a patron's total fines within the $99.99 the account can hold when a long-overdue book is returned", async () => {
    const owing = await createAccount("patron");
    const pool = await getPool();
    await pool
      .request()
      .input("id", sql.VarChar(100), owing)
      .query("UPDATE dbo.account SET fines = 50.5 WHERE loginID = @id");
    const book = await createBook();
    const copy = await addCopyRow(book.id, shelf, "onLoan");
    await createLoan({ bookId: book.id, copyNumber: copy, patron: owing, loanDate: "2000-01-01", dueDate: "2000-01-15" });

    const result = await returnCopy(librarian, { bookId: book.id, copyNumber: copy });

    expect(result.fine).toBe(99.99);
    expect(await accountFines(owing)).toBe(99.99);
  });

  it("adds a small overdue fine to the patron's existing balance exactly", async () => {
    const owing = await createAccount("patron");
    const pool = await getPool();
    await pool
      .request()
      .input("id", sql.VarChar(100), owing)
      .query("UPDATE dbo.account SET fines = 1.25 WHERE loginID = @id");
    const book = await createBook();
    const copy = await addCopyRow(book.id, shelf, "onLoan");
    await createLoan({ bookId: book.id, copyNumber: copy, patron: owing, loanDate: "2090-01-01", dueDate: "2090-01-15" });

    const result = await returnCopy(librarian, { bookId: book.id, copyNumber: copy, returnDate: "2090-01-18" });

    expect(result.fine).toBe(3);
    expect(await accountFines(owing)).toBe(4.25);
  });

  it("denies patrons and signed-out users", async () => {
    await expect(listActiveLoans(patron, "")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(listActiveLoans(null, "")).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });
});
