import "server-only";
import { getPool, sql, withTransaction } from "./db";
import { requireLibrarian } from "./auth";
import { ServiceError } from "./errors";
import { requireText } from "./validation";
import { MAX_ACCOUNT_FINE } from "./config";
import { MIN_PASSWORD_LENGTH } from "./session";

export interface NewAccountInput {
  loginId?: unknown;
  name?: unknown;
  address?: unknown;
  password?: unknown;
  accountType?: unknown;
}

export interface CreatedAccount {
  loginId: string;
  name: string;
  accountType: "patron" | "librarian";
}

const DUPLICATE_KEY = [2627, 2601];
const LOGIN_ID_PATTERN = /^[A-Za-z0-9._-]{3,100}$/;

// Passwords are stored as plain text like the rest of the account table, so only length is checked.
export async function createAccount(
  actor: string | null,
  input: NewAccountInput,
): Promise<CreatedAccount> {
  await requireLibrarian(actor);

  const loginId = requireText(input.loginId, "Login ID", 100);
  if (!LOGIN_ID_PATTERN.test(loginId)) {
    throw new ServiceError(
      "INVALID_INPUT",
      "Login ID must be 3-100 characters: letters, numbers, dots, dashes or underscores.",
    );
  }
  const name = requireText(input.name, "Name", 200);
  const address = requireText(input.address, "Address", 150);
  if (
    typeof input.password !== "string" ||
    input.password.length < MIN_PASSWORD_LENGTH ||
    input.password.length > 100
  ) {
    throw new ServiceError(
      "INVALID_INPUT",
      `Password must be ${MIN_PASSWORD_LENGTH}-100 characters.`,
    );
  }
  if (input.accountType !== "patron" && input.accountType !== "librarian") {
    throw new ServiceError("INVALID_INPUT", "Choose an account type: patron or librarian.");
  }

  const pool = await getPool();
  const existing = await pool
    .request()
    .input("id", sql.VarChar(100), loginId)
    .query("SELECT 1 AS x FROM dbo.account WHERE loginID = @id");
  if (existing.recordset.length) {
    throw new ServiceError("ACCOUNT_EXISTS", `Login ID "${loginId}" is already taken.`);
  }

  try {
    await pool
      .request()
      .input("id", sql.VarChar(100), loginId)
      .input("name", sql.NVarChar(sql.MAX), name)
      .input("pw", sql.VarChar(100), input.password)
      .input("address", sql.VarChar(150), address)
      .input("type", sql.NVarChar(255), input.accountType)
      .query(
        "INSERT INTO dbo.account (loginID, name, password, address, fines, accountType) VALUES (@id, @name, @pw, @address, 0, @type)",
      );
  } catch (err) {
    if (DUPLICATE_KEY.includes((err as { number?: number }).number ?? 0)) {
      throw new ServiceError("ACCOUNT_EXISTS", `Login ID "${loginId}" is already taken.`);
    }
    throw err;
  }
  return { loginId, name, accountType: input.accountType };
}

export interface AccountSummary {
  loginId: string;
  name: string;
  accountType: string;
  fines: number;
}

export interface AccountDetails extends AccountSummary {
  address: string;
}

// Matches the login ID or name; an empty query lists the first accounts alphabetically.
export async function searchAccounts(actor: string | null, query: string): Promise<AccountSummary[]> {
  await requireLibrarian(actor);
  const like = `%${query.trim().replace(/[\\%_[]/g, (c) => `\\${c}`)}%`;
  const pool = await getPool();
  const result = await pool
    .request()
    .input("like", sql.NVarChar(300), like)
    .query(
      `SELECT TOP 50 loginID, name, accountType, fines FROM dbo.account
       WHERE loginID LIKE @like ESCAPE '\\' OR name LIKE @like ESCAPE '\\'
       ORDER BY name, loginID`,
    );
  return result.recordset.map((r) => ({
    loginId: r.loginID,
    name: r.name,
    accountType: r.accountType,
    fines: r.fines,
  }));
}

export async function getAccount(actor: string | null, loginId: string): Promise<AccountDetails> {
  await requireLibrarian(actor);
  const pool = await getPool();
  const result = await pool
    .request()
    .input("id", sql.VarChar(100), loginId)
    .query("SELECT loginID, name, address, fines, accountType FROM dbo.account WHERE loginID = @id");
  const row = result.recordset[0];
  if (!row || row.loginID !== loginId) {
    throw new ServiceError("ACCOUNT_NOT_FOUND", "That account does not exist.");
  }
  return {
    loginId: row.loginID,
    name: row.name,
    address: row.address,
    fines: row.fines,
    accountType: row.accountType,
  };
}

export interface UpdateAccountInput {
  name?: unknown;
  address?: unknown;
  fines?: unknown;
  accountType?: unknown;
  password?: unknown;
}

// The login ID is the key other tables point at, so it can't be changed.
// A blank password leaves the current one in place.
export async function updateAccount(
  actor: string | null,
  loginId: string,
  input: UpdateAccountInput,
): Promise<AccountDetails> {
  const actorId = await requireLibrarian(actor);

  const name = requireText(input.name, "Name", 200);
  const address = requireText(input.address, "Address", 150);
  const fines =
    typeof input.fines === "string" && input.fines.trim() !== "" ? Number(input.fines) : input.fines;
  if (
    typeof fines !== "number" ||
    !Number.isFinite(fines) ||
    fines < 0 ||
    fines > MAX_ACCOUNT_FINE ||
    Math.round(fines * 100) / 100 !== fines
  ) {
    throw new ServiceError(
      "INVALID_INPUT",
      `Fines must be an amount from $0 to $${MAX_ACCOUNT_FINE.toFixed(2)}, with at most 2 decimal places.`,
    );
  }
  if (input.accountType !== "patron" && input.accountType !== "librarian") {
    throw new ServiceError("INVALID_INPUT", "Choose an account type: patron or librarian.");
  }
  const accountType = input.accountType;
  let password: string | null = null;
  if (input.password !== undefined && input.password !== null && input.password !== "") {
    if (
      typeof input.password !== "string" ||
      input.password.length < MIN_PASSWORD_LENGTH ||
      input.password.length > 100
    ) {
      throw new ServiceError(
        "INVALID_INPUT",
        `Password must be ${MIN_PASSWORD_LENGTH}-100 characters.`,
      );
    }
    password = input.password;
  }

  // The fine is read under a lock so a concurrent payment or Next-day run can't slip past the check.
  return withTransaction(async (tx) => {
    const found = await tx
      .request()
      .input("id", sql.VarChar(100), loginId)
      .query(
        "SELECT loginID, accountType, fines FROM dbo.account WITH (UPDLOCK, ROWLOCK) WHERE loginID = @id",
      );
    const current = found.recordset[0];
    if (!current || current.loginID !== loginId) {
      throw new ServiceError("ACCOUNT_NOT_FOUND", "That account does not exist.");
    }
    if (actorId === loginId && accountType !== current.accountType) {
      throw new ServiceError("INVALID_INPUT", "You can't change your own account type.");
    }
    // A librarian can reduce or clear a fine, never add to one (new fines come from Next-day processing).
    const currentFines = Number(current.fines);
    if (fines > currentFines) {
      throw new ServiceError(
        "INVALID_INPUT",
        `Fines can only be reduced or cleared, not increased. This account currently owes $${currentFines.toFixed(2)}.`,
      );
    }

    await tx
      .request()
      .input("id", sql.VarChar(100), loginId)
      .input("name", sql.NVarChar(sql.MAX), name)
      .input("address", sql.VarChar(150), address)
      .input("fines", sql.Decimal(6, 2), fines)
      .input("type", sql.NVarChar(255), accountType)
      .input("pw", sql.VarChar(100), password)
      .query(
        `UPDATE dbo.account SET name = @name, address = @address, fines = @fines, accountType = @type,
           password = COALESCE(@pw, password) WHERE loginID = @id`,
      );
    return { loginId, name, address, fines, accountType };
  });
}

// Refuses while the user still owes something to or from the library: unpaid fines, books on loan
// or holds. Returned loans are history only, but their rows would block the delete, so they go too.
export async function deleteAccount(actor: string | null, loginId: string): Promise<void> {
  const actorId = await requireLibrarian(actor);
  if (actorId === loginId) {
    throw new ServiceError("INVALID_INPUT", "You can't delete your own account.");
  }

  await withTransaction(async (tx) => {
    const account = await tx
      .request()
      .input("id", sql.VarChar(100), loginId)
      .query("SELECT loginID, fines FROM dbo.account WITH (UPDLOCK, ROWLOCK) WHERE loginID = @id");
    const row = account.recordset[0];
    if (!row || row.loginID !== loginId) {
      throw new ServiceError("ACCOUNT_NOT_FOUND", "That account does not exist.");
    }

    const open = await tx
      .request()
      .input("id", sql.VarChar(100), loginId)
      .query(
        `SELECT (SELECT COUNT(*) FROM dbo.loan WHERE onLoanTo = @id AND returnDate IS NULL) AS loans,
                (SELECT COUNT(*) FROM dbo.hold WHERE onHoldTo = @id) AS holds`,
      );
    const { loans, holds } = open.recordset[0] as { loans: number; holds: number };
    const reasons: string[] = [];
    if (row.fines > 0) reasons.push(`$${Number(row.fines).toFixed(2)} in unpaid fines`);
    if (loans > 0) reasons.push(`${loans} book${loans === 1 ? "" : "s"} on loan`);
    if (holds > 0) reasons.push(`${holds} hold${holds === 1 ? "" : "s"}`);
    if (reasons.length) {
      throw new ServiceError("ACCOUNT_IN_USE", `Can't delete this user: ${reasons.join(", ")}.`);
    }

    await tx
      .request()
      .input("id", sql.VarChar(100), loginId)
      .query(
        `DELETE FROM dbo.loan WHERE onLoanTo = @id AND returnDate IS NOT NULL;
         DELETE FROM dbo.account WHERE loginID = @id;`,
      );
  });
}
