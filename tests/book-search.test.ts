import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getBookByTitle, searchBooks } from "@/lib/bookSearch";
import { getPool, sql } from "@/lib/db";
import {
  TEST_PREFIX,
  addCopyRow,
  cleanup,
  createAccount,
  createBook,
  createHold,
  createLoan,
  createShelf,
} from "./helpers";

let shelf: number;
let patron: string;
const author = `${TEST_PREFIX} Searchable Author`;

async function linkAuthor(bookId: number) {
  const pool = await getPool();
  const existing = await pool
    .request()
    .input("n", sql.VarChar(sql.MAX), author)
    .query("SELECT TOP 1 id FROM dbo.author WHERE name = @n");
  let id = existing.recordset[0]?.id as number | undefined;
  if (id === undefined) {
    const made = await pool
      .request()
      .input("n", sql.VarChar(sql.MAX), author)
      .query("INSERT INTO dbo.author (name) OUTPUT INSERTED.id VALUES (@n)");
    id = made.recordset[0].id as number;
  }
  await pool
    .request()
    .input("b", sql.Int, bookId)
    .input("a", sql.Int, id)
    .query("INSERT INTO dbo.book_author (bookID, authorID) VALUES (@b, @a)");
}

beforeAll(async () => {
  shelf = await createShelf(50);
  patron = await createAccount("patron");
});

afterAll(cleanup);

describe("Book search", () => {
  it("finds a book that has no copies and marks it as not on a shelf", async () => {
    const book = await createBook();

    const { books } = await searchBooks({ isbn: book.isbn });

    expect(books).toHaveLength(1);
    expect(books[0]).toMatchObject({ id: book.id, copies: 0, onShelf: 0, checkedOut: 0, onHold: 0 });
  });

  it("counts two copies on a shelf as two", async () => {
    const book = await createBook();
    await addCopyRow(book.id, shelf, "onShelf");
    await addCopyRow(book.id, shelf, "onShelf");

    const { books } = await searchBooks({ isbn: book.isbn });

    expect(books[0]).toMatchObject({ copies: 2, onShelf: 2, checkedOut: 0, onHold: 0 });
  });

  it("reports on-shelf, checked-out and on-hold copies separately", async () => {
    const book = await createBook();
    await addCopyRow(book.id, shelf, "onShelf");
    const loaned = await addCopyRow(book.id, shelf, "onLoan");
    await createLoan({ bookId: book.id, copyNumber: loaned, patron, loanDate: "2090-01-01", dueDate: "2090-01-15" });
    const held = await addCopyRow(book.id, shelf, "onHold");
    await createHold({ bookId: book.id, copyNumber: held, patron, holdDate: "2090-01-01", expirationDate: "2090-01-04" });
    const both = await addCopyRow(book.id, shelf, "onLoanAndOnHold");
    await createLoan({ bookId: book.id, copyNumber: both, patron, loanDate: "2090-01-01", dueDate: "2090-01-15" });
    await createHold({ bookId: book.id, copyNumber: both, patron, holdDate: "2090-01-02", expirationDate: "2090-01-05" });

    const { books } = await searchBooks({ isbn: book.isbn });
    const byTitle = await getBookByTitle(books[0].title);

    expect(books[0]).toMatchObject({ copies: 4, onShelf: 1, checkedOut: 2, onHold: 2 });
    expect(byTitle).toMatchObject({ copies: 4, onShelf: 1, checkedOut: 2, onHold: 2 });
  });

  it("searches by title (case-insensitive, partial), ISBN, author, genre and year range", async () => {
    const a = await createBook();
    const b = await createBook();
    await linkAuthor(a.id);
    const pool = await getPool();
    await pool
      .request()
      .input("id", sql.Int, b.id)
      .query("UPDATE dbo.book SET genre = 'Zz Test Genre', releaseYear = 1999 WHERE id = @id");

    expect((await searchBooks({ query: TEST_PREFIX.toLowerCase() })).total).toBeGreaterThanOrEqual(2);
    expect((await searchBooks({ title: a.isbn })).books).toHaveLength(0);
    expect((await searchBooks({ query: a.isbn })).books.map((x) => x.id)).toEqual([a.id]);
    expect((await searchBooks({ author: "searchable author" })).books.map((x) => x.id)).toEqual([a.id]);
    expect((await searchBooks({ genre: "Zz Test Genre" })).books.map((x) => x.id)).toEqual([b.id]);
    expect((await searchBooks({ query: TEST_PREFIX, startYear: 1999, endYear: 1999 })).books.map((x) => x.id)).toEqual([b.id]);
    expect((await searchBooks({ query: TEST_PREFIX, startYear: 2001 })).books).toHaveLength(0);
  });

  it("filters by status, and a book in several states shows under each of them", async () => {
    const mixed = await createBook(); // one copy on a shelf and one checked out
    await addCopyRow(mixed.id, shelf, "onShelf");
    const out = await addCopyRow(mixed.id, shelf, "onLoan");
    await createLoan({ bookId: mixed.id, copyNumber: out, patron, loanDate: "2090-01-01", dueDate: "2090-01-15" });
    const shelfOnly = await createBook();
    await addCopyRow(shelfOnly.id, shelf, "onShelf");
    const heldOnly = await createBook();
    const held = await addCopyRow(heldOnly.id, shelf, "onHold");
    await createHold({ bookId: heldOnly.id, copyNumber: held, patron, holdDate: "2090-01-01", expirationDate: "2090-01-04" });
    const none = await createBook();
    const ids = async (status: "onShelf" | "checkedOut" | "onHold" | "noCopies" | undefined) =>
      (await searchBooks({ query: TEST_PREFIX, status })).books.map((b) => b.id).sort((a, b) => a - b);
    const sorted = (...xs: number[]) => xs.sort((a, b) => a - b);

    expect(await ids("onShelf")).toEqual(expect.arrayContaining([mixed.id, shelfOnly.id]));
    expect(await ids("onShelf")).not.toContain(heldOnly.id);
    expect(await ids("checkedOut")).toContain(mixed.id);
    expect(await ids("checkedOut")).not.toContain(shelfOnly.id);
    expect(await ids("onHold")).toContain(heldOnly.id);
    expect(await ids("onHold")).not.toContain(mixed.id);
    expect(await ids("noCopies")).toContain(none.id);
    expect(await ids("noCopies")).not.toContain(mixed.id);
    expect(await ids(undefined)).toEqual(expect.arrayContaining(sorted(mixed.id, shelfOnly.id, heldOnly.id, none.id)));
  });

  it("returns an empty result for a book that doesn't exist and treats wildcards literally", async () => {
    expect((await searchBooks({ query: "zzzz no such book qqqq" })).books).toEqual([]);
    expect((await searchBooks({ query: "%" })).books).toEqual([]);
    expect(await getBookByTitle("zzzz no such book qqqq")).toBeNull();
  });

  it("searches the whole catalog with no query and caps the page size", async () => {
    const { total, books } = await searchBooks({});

    expect(total).toBeGreaterThanOrEqual(500);
    expect(books).toHaveLength(100);
  });
});
