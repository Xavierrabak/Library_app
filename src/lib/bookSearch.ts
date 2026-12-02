import "server-only";
import { getPool, sql } from "./db";
import { COPY_STATUS } from "./config";

export interface BookResult {
  id: number;
  isbn: string | null;
  title: string;
  genre: string;
  series: string | null;
  year: number | null;
  authors: string[];
  copies: number;
  onShelf: number;
  checkedOut: number;
  onHold: number;
}

export const BOOK_STATUS_FILTERS = ["onShelf", "checkedOut", "onHold", "noCopies"] as const;
export type BookStatusFilter = (typeof BOOK_STATUS_FILTERS)[number];

export interface BookSearchInput {
  query?: string;
  title?: string;
  author?: string;
  isbn?: string;
  genre?: string;
  // A book matches every status any of its copies is in; "noCopies" means it isn't on a shelf at all.
  status?: BookStatusFilter;
  startYear?: number;
  endYear?: number;
}

const STATUS_WHERE: Record<BookStatusFilter, string> = {
  onShelf: `EXISTS (SELECT 1 FROM dbo.book_copy c WHERE c.id = b.id AND c.status = '${COPY_STATUS.onShelf}')`,
  checkedOut: `EXISTS (SELECT 1 FROM dbo.book_copy c WHERE c.id = b.id
                 AND c.status IN ('${COPY_STATUS.onLoan}', '${COPY_STATUS.onLoanAndOnHold}'))`,
  onHold: `EXISTS (SELECT 1 FROM dbo.book_copy c WHERE c.id = b.id
             AND c.status IN ('${COPY_STATUS.onHold}', '${COPY_STATUS.onLoanAndOnHold}'))`,
  noCopies: `NOT EXISTS (SELECT 1 FROM dbo.book_copy c WHERE c.id = b.id AND c.status <> '${COPY_STATUS.offShelf}')`,
};

export const SEARCH_LIMIT = 100;

const like = (text: string) => `%${text.trim().replace(/[\\%_[]/g, (c) => `\\${c}`)}%`;

// Copies are counted per status; a copy that is on loan with a waiting hold counts in both groups.
const SELECT_BOOKS = `
  SELECT TOP (@limit) b.id, b.isbn, b.title, b.genre, b.series, b.releaseYear,
    (SELECT STRING_AGG(CAST(a.name AS nvarchar(max)), '; ') WITHIN GROUP (ORDER BY a.name)
       FROM dbo.book_author ba JOIN dbo.author a ON a.id = ba.authorID WHERE ba.bookID = b.id) AS authors,
    (SELECT COUNT(*) FROM dbo.book_copy c WHERE c.id = b.id) AS copies,
    (SELECT COUNT(*) FROM dbo.book_copy c WHERE c.id = b.id AND c.status = '${COPY_STATUS.onShelf}') AS onShelf,
    (SELECT COUNT(*) FROM dbo.book_copy c WHERE c.id = b.id
       AND c.status IN ('${COPY_STATUS.onLoan}', '${COPY_STATUS.onLoanAndOnHold}')) AS checkedOut,
    (SELECT COUNT(*) FROM dbo.book_copy c WHERE c.id = b.id
       AND c.status IN ('${COPY_STATUS.onHold}', '${COPY_STATUS.onLoanAndOnHold}')) AS onHold
  FROM dbo.book b`;

function toResult(r: Record<string, unknown>): BookResult {
  return {
    id: r.id as number,
    isbn: (r.isbn as string | null)?.trim() ?? null,
    title: r.title as string,
    genre: r.genre as string,
    series: (r.series as string | null) ?? null,
    year: (r.releaseYear as number | null) ?? null,
    authors: r.authors ? String(r.authors).split("; ") : [],
    copies: r.copies as number,
    onShelf: r.onShelf as number,
    checkedOut: r.checkedOut as number,
    onHold: r.onHold as number,
  };
}

export async function searchBooks(
  input: BookSearchInput,
): Promise<{ total: number; books: BookResult[] }> {
  const pool = await getPool();
  const where: string[] = [];
  const request = pool.request().input("limit", sql.Int, SEARCH_LIMIT);
  const bind = (name: string, value: string) => request.input(name, sql.NVarChar(400), value);

  const query = input.query?.trim();
  if (query) {
    bind("q", like(query));
    where.push(
      `(b.title LIKE @q ESCAPE '\\' OR b.isbn LIKE @q ESCAPE '\\' OR b.series LIKE @q ESCAPE '\\'
        OR b.genre LIKE @q ESCAPE '\\'
        OR EXISTS (SELECT 1 FROM dbo.book_author ba JOIN dbo.author a ON a.id = ba.authorID
                   WHERE ba.bookID = b.id AND a.name LIKE @q ESCAPE '\\'))`,
    );
  }
  if (input.title?.trim()) {
    bind("title", like(input.title));
    where.push("b.title LIKE @title ESCAPE '\\'");
  }
  if (input.author?.trim()) {
    bind("author", like(input.author));
    where.push(
      `EXISTS (SELECT 1 FROM dbo.book_author ba JOIN dbo.author a ON a.id = ba.authorID
               WHERE ba.bookID = b.id AND a.name LIKE @author ESCAPE '\\')`,
    );
  }
  if (input.isbn?.trim()) {
    bind("isbn", like(input.isbn.replace(/-/g, "")));
    where.push("b.isbn LIKE @isbn ESCAPE '\\'");
  }
  if (input.genre && input.genre !== "All") {
    bind("genre", input.genre);
    where.push("b.genre = @genre");
  }
  if (input.status && input.status in STATUS_WHERE) {
    where.push(STATUS_WHERE[input.status]);
  }
  if (input.startYear !== undefined) {
    request.input("startYear", sql.Int, input.startYear);
    where.push("b.releaseYear >= @startYear");
  }
  if (input.endYear !== undefined) {
    request.input("endYear", sql.Int, input.endYear);
    where.push("b.releaseYear <= @endYear");
  }

  const clause = where.length ? ` WHERE ${where.join(" AND ")}` : "";
  const found = await request.query(
    `${SELECT_BOOKS}${clause} ORDER BY b.title, b.id;
     SELECT COUNT(*) AS total FROM dbo.book b${clause};`,
  );
  const sets = found.recordsets as unknown as Record<string, unknown>[][];
  return {
    total: sets[1][0].total as number,
    books: sets[0].map(toResult),
  };
}

export async function listGenres(): Promise<string[]> {
  const pool = await getPool();
  const r = await pool.request().query("SELECT DISTINCT genre FROM dbo.book ORDER BY genre");
  return r.recordset.map((row) => row.genre as string);
}

// Titles aren't unique, so when two editions share one, the first by ID wins.
export async function getBookByTitle(title: string): Promise<BookResult | null> {
  const pool = await getPool();
  const r = await pool
    .request()
    .input("limit", sql.Int, 1)
    .input("title", sql.NVarChar(255), title)
    .query(`${SELECT_BOOKS} WHERE b.title = @title ORDER BY b.id`);
  return r.recordset[0] ? toResult(r.recordset[0]) : null;
}
