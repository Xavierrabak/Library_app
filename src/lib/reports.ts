import "server-only";
import { getPool, sql } from "./db";
import { ServiceError } from "./errors";
import { countShelf, ShelfInfo, shelfLimit } from "./inventory";

export interface BookCopyInfo {
  bookId: number;
  copyNumber: number;
  isbn?: number;
  shelfId: number;
  title: string;
  genre: string;
  series?: string;
  releaseYear?: string;
  authors?: Array<AuthorInfo>;
  status: string;
}

export interface AuthorInfo {
  authorID: number;
  name: string;
  books?: Array<BookCopyInfo>;
}

export interface LoanInfo {
  bookId: number;
  isbn: string;
  bookTitle: string;
  shelfID: number;
  copyNumber: number;
  onLoanTo: string;
  loanDate: Date;
  dueDate: Date;
  returnDate?: Date;
  fines: number;
  // Part of `fines` already paid (only tracked for open loans).
  finesPaid?: number;
}

export interface HoldInfo {
  bookId: number;
  isbn: string;
  bookTitle: string;
  shelfID: number;
  copyNumber: number;
  onHoldTo: string;
  holdDate: Date;
  expirationDate: Date;
}

export interface AccountInfo {
  loginId: string;
  name: string;
  address: string;
  fines: number;
  accountType: string;
}

export interface ReportInfo {
  reportType: string;
  startDate?: Date;
  endDate?: Date;
  shelfInfo?: ShelfInfo;
  booksOnShelf?: Array<BookCopyInfo>;
  accountInfo?: AccountInfo;
  loans?: Array<LoanInfo>;
  holds?: Array<HoldInfo>;
  returns?: Array<LoanInfo>;
}

export async function generatePatronReport(
  patronID: string,
): Promise<ReportInfo> {
  return {
    reportType: "patronOverview",
    accountInfo: await getAccountInfo(patronID),
    loans: await getLoans(patronID, undefined, undefined),
    holds: await getHolds(patronID, undefined, undefined),
    returns: await getReturns(patronID, undefined, undefined),
  };
}

export async function generateReport(
  reportType: string,
  startDate?: Date,
  endDate?: Date,
  patronID?: string,
  shelfID?: number,
): Promise<ReportInfo> {
  switch (reportType) {
    case "loans":
      return {
        reportType: "loans",
        loans: await getLoans(patronID, startDate, endDate),
      };
    case "holds":
      return {
        reportType: "holds",
        holds: await getHolds(patronID, startDate, endDate),
      };
    case "returns":
      return {
        reportType: "returns",
        returns: await getReturns(patronID, startDate, endDate),
      };
    case "patronOverview":
      return {
        reportType: "patronOverview",
        accountInfo: await getAccountInfo(patronID!),
        loans: await getLoans(patronID, startDate, endDate),
        holds: await getHolds(patronID, startDate, endDate),
        returns: await getReturns(patronID, startDate, endDate),
      };
    case "shelf":
      return {
        reportType: "shelf",
        shelfInfo: await getShelfInfo(shelfID!),
        booksOnShelf: await getBooksOnShelf(shelfID!),
      };
    default:
      throw new ServiceError(
        "INVALID_INPUT",
        `The report type ${reportType} is invalid.`,
      );
  }
}

export async function getShelfInfo(shelfId: number): Promise<ShelfInfo> {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("id", sql.Int, shelfId)
    .query(
      "SELECT shelf.id, shelf.capacity FROM shelf WITH (READCOMMITTEDLOCK) WHERE shelf.id = @id",
    );

  const shelf = result.recordset[0];
  if (!shelf) {
    throw new ServiceError(
      "SHELF_NOT_FOUND",
      `Shelf ${shelfId} does not exist.`,
    );
  }

  return {
    id: shelfId,
    count: await countShelf(pool, shelfId),
    capacity: shelfLimit(shelf.capacity),
  };
}

// If no patronID is specified, all patron loans are included.
// If no dates are specified, then no range is used.
export async function getLoans(
  patronID?: string,
  startDate?: Date,
  endDate?: Date,
): Promise<Array<LoanInfo>> {
  const query = `
  SELECT loan.*, book.title, book.isbn, book_copy.shelfID FROM dbo.loan 
  WITH (READCOMMITTEDLOCK) 
  INNER JOIN book ON book.id = loan.bookID INNER JOIN book_copy ON book_copy.id = loan.bookID AND book_copy.copyNumber = loan.copyNumber
  WHERE returnDate IS NULL 
  ${patronID ? "AND onLoanTo = @id" : ""} 
  ${startDate ? "AND loanDate >= @startDate" : ""} 
  ${endDate ? "AND loanDate <= @endDate" : ""} 
  ORDER BY loan.dueDate DESC
  `;

  const pool = await getPool();
  const result = await pool
    .request()
    .input("id", sql.VarChar, patronID ?? "")
    .input("startDate", sql.Date, startDate ?? new Date(0, 0, 0))
    .input("endDate", sql.Date, endDate ?? new Date(0, 0, 0))
    .query(query);

  return result.recordset.map((record) => {
    return {
      bookId: record.bookID,
      isbn: record.isbn,
      bookTitle: record.title,
      shelfID: record.shelfID,
      copyNumber: record.copyNumber,
      onLoanTo: record.onLoanTo,
      loanDate: record.loanDate,
      dueDate: record.dueDate,
      returnDate: record.returnDate,
      fines: record.fines,
      finesPaid: Number(record.finesPaid ?? 0),
    };
  });
}

// If no patronID is specified, all patron returns are included.
// If no dates are specified, then no range is used.
export async function getReturns(
  patronID?: string,
  startDate?: Date,
  endDate?: Date,
): Promise<Array<LoanInfo>> {
  const query = `
  SELECT loan.*, book.title, book.isbn, book_copy.shelfID FROM dbo.loan 
  WITH (READCOMMITTEDLOCK) 
  INNER JOIN book ON book.id = loan.bookID INNER JOIN book_copy ON book_copy.id = loan.bookID AND book_copy.copyNumber = loan.copyNumber
  WHERE returnDate IS NOT NULL 
  ${patronID ? "AND onLoanTo = @id" : ""} 
  ${startDate ? "AND returnDate >= @startDate" : ""} 
  ${endDate ? "AND returnDate <= @endDate" : ""} 
  ORDER BY loan.returnDate DESC
  `;
  const pool = await getPool();
  const result = await pool
    .request()
    .input("id", sql.VarChar, patronID ?? "")
    .input("startDate", sql.Date, startDate ?? new Date(0, 0, 0))
    .input("endDate", sql.Date, endDate ?? new Date(0, 0, 0))
    .query(query);

  return result.recordset.map((record) => {
    return {
      bookId: record.bookID,
      isbn: record.isbn,
      bookTitle: record.title,
      shelfID: record.shelfID,
      copyNumber: record.copyNumber,
      onLoanTo: record.onLoanTo,
      loanDate: record.loanDate,
      dueDate: record.dueDate,
      returnDate: record.returnDate,
      fines: record.fines,
    };
  });
}

// If no patronID is specified, all patron holds are included.
// If no dates are specified, then no range is used.
export async function getHolds(
  patronID?: string,
  startDate?: Date,
  endDate?: Date,
): Promise<Array<HoldInfo>> {
  const query = `
  SELECT hold.*, book.title, book.isbn, book_copy.shelfID FROM dbo.hold 
  WITH (READCOMMITTEDLOCK) 
  INNER JOIN book ON book.id = hold.bookID INNER JOIN book_copy ON book_copy.id = hold.bookID AND book_copy.copyNumber = hold.copyNumber
  ${patronID ? "WHERE onHoldTo = @id" : ""} 
  ${patronID && startDate ? "AND" : startDate ? "WHERE" : ""} ${startDate ? "holdDate >= @startDate" : ""} 
  ${(patronID || startDate) && endDate ? "AND" : endDate ? "WHERE" : ""} ${endDate ? "holdDate <= @endDate" : ""} 
  ORDER BY hold.expirationDate DESC
  `;

  const pool = await getPool();
  const result = await pool
    .request()
    .input("id", sql.VarChar, patronID ?? "")
    .input("startDate", sql.Date, startDate ?? new Date(0, 0, 0))
    .input("endDate", sql.Date, endDate ?? new Date(0, 0, 0))
    .query(query);

  return result.recordset.map((record) => {
    return {
      bookId: record.bookID,
      isbn: record.isbn,
      bookTitle: record.title,
      shelfID: record.shelfID,
      copyNumber: record.copyNumber,
      onHoldTo: record.onHoldTo,
      holdDate: record.holdDate,
      expirationDate: record.expirationDate,
    };
  });
}

export async function getBooksOnShelf(
  shelfId: number,
): Promise<Array<BookCopyInfo>> {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("id", sql.Int, shelfId)
    .query(
      `SELECT book_copy.id, book.isbn, book.title, book.genre, book.series, book.releaseYear, book_copy.copyNumber, book_copy.status FROM book_copy
      WITH (READCOMMITTEDLOCK) 
      INNER JOIN book ON book_copy.id = book.id 
      WHERE shelfID = @id
      ORDER BY book.title DESC`,
    );

  return await Promise.all(
    result.recordset.map(async (record) => {
      return {
        bookId: record.id,
        copyNumber: record.copyNumber,
        isbn: record.isbn ?? "None",
        shelfId,
        title: record.title,
        genre: record.genre,
        series: record.series ?? "None",
        releaseYear: record.releaseYear?.toString() ?? "Unknown",
        authors: await getAuthors(record.id),
        status: record.status,
      };
    }),
  );
}

export async function getAuthors(bookId: number): Promise<Array<AuthorInfo>> {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("id", sql.Int, bookId)
    .query(
      `SELECT author.id, author.name, book.title FROM book_author 
      WITH (READCOMMITTEDLOCK) 
      INNER JOIN author ON book_author.authorID = author.id 
      INNER JOIN book ON book_author.bookID = book.id 
      WHERE bookID = @id 
      ORDER BY author.name`,
    );

  return result.recordset.map((record) => {
    return {
      authorID: record.id,
      name: record.name,
    };
  });
}

export async function getAccountInfo(loginId: string): Promise<AccountInfo> {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("id", sql.VarChar, loginId)
    .query(
      "SELECT * FROM account WITH (READCOMMITTEDLOCK) WHERE loginID = @id",
    );

  const account = result.recordset[0];
  if (!account) {
    throw new ServiceError(
      "ACCOUNT_NOT_FOUND",
      `Account ${loginId} does not exist.`,
    );
  }

  return {
    loginId: account.loginID,
    name: account.name,
    address: account.address,
    fines: account.fines,
    accountType: account.accountType,
  };
}
