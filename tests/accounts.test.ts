import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAccount, deleteAccount, getAccount, searchAccounts, updateAccount } from "@/lib/accounts";
import { getPool, sql } from "@/lib/db";
import {
  TEST_ACCOUNT_PREFIX,
  addCopyRow,
  cleanup,
  createAccount as seedAccount,
  createBook,
  createHold,
  createLoan,
  createShelf,
} from "./helpers";

let librarian: string;
let patron: string;

beforeAll(async () => {
  librarian = await seedAccount("librarian");
  patron = await seedAccount("patron");
});

afterAll(cleanup);

const newId = () => `${TEST_ACCOUNT_PREFIX}new_${Math.random().toString(36).slice(2, 10)}`;
const valid = (loginId = newId()) => ({
  loginId,
  name: "New Person",
  address: "1 Test Street",
  password: "password123",
  accountType: "patron",
});

async function row(loginId: string) {
  const pool = await getPool();
  const r = await pool
    .request()
    .input("id", sql.VarChar(100), loginId)
    .query("SELECT name, address, password, fines, accountType FROM dbo.account WHERE loginID = @id");
  return r.recordset[0];
}

async function setFines(loginId: string, fines: number) {
  const pool = await getPool();
  await pool
    .request()
    .input("id", sql.VarChar(100), loginId)
    .input("f", sql.Decimal(6, 2), fines)
    .query("UPDATE dbo.account SET fines = @f WHERE loginID = @id");
}

describe("Create account", () => {
  it("lets a librarian create a patron with a zero balance", async () => {
    const input = valid();
    const created = await createAccount(librarian, input);

    expect(created).toMatchObject({ loginId: input.loginId, accountType: "patron" });
    expect(await row(input.loginId)).toMatchObject({
      name: "New Person",
      address: "1 Test Street",
      fines: 0,
      accountType: "patron",
    });
  });

  it("lets a librarian create another librarian", async () => {
    const input = { ...valid(), accountType: "librarian" };
    await createAccount(librarian, input);

    expect((await row(input.loginId)).accountType).toBe("librarian");
  });

  it("denies patrons and signed-out users without creating anything", async () => {
    const input = valid();

    await expect(createAccount(patron, input)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(createAccount(null, input)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    expect(await row(input.loginId)).toBeUndefined();
  });

  it("rejects a duplicate login ID and leaves the original unchanged", async () => {
    const input = valid();
    await createAccount(librarian, input);

    await expect(
      createAccount(librarian, { ...input, name: "Someone Else", password: "different123" }),
    ).rejects.toMatchObject({ code: "ACCOUNT_EXISTS" });
    expect(await row(input.loginId)).toMatchObject({ name: "New Person", password: "password123" });
  });

  it("rejects invalid details", async () => {
    const base = valid();
    for (const bad of [
      { ...base, loginId: "  " },
      { ...base, loginId: "has space" },
      { ...base, name: "" },
      { ...base, address: "" },
      { ...base, password: "short" },
      { ...base, accountType: "admin" },
    ]) {
      await expect(createAccount(librarian, bad)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    }
    expect(await row(base.loginId)).toBeUndefined();
  });
});

describe("Search and edit accounts", () => {
  it("finds users by name or login ID and reports their unpaid fines", async () => {
    const input = { ...valid(), name: "Zelda Findable" };
    await createAccount(librarian, input);
    const pool = await getPool();
    await pool
      .request()
      .input("id", sql.VarChar(100), input.loginId)
      .query("UPDATE dbo.account SET fines = 7 WHERE loginID = @id");

    const byName = await searchAccounts(librarian, "zelda find");
    const byId = await searchAccounts(librarian, input.loginId);

    expect(byName).toEqual([
      { loginId: input.loginId, name: "Zelda Findable", accountType: "patron", fines: 7 },
    ]);
    expect(byId.map((a) => a.loginId)).toContain(input.loginId);
    expect(await searchAccounts(librarian, "no such person zzzqqq")).toEqual([]);
  });

  it("updates details, keeps the password when blank, and changes it when given", async () => {
    const input = valid();
    await createAccount(librarian, input);
    await setFines(input.loginId, 9);

    await updateAccount(librarian, input.loginId, {
      name: "Renamed Person",
      address: "9 New Road",
      fines: "4.25",
      accountType: "patron",
      password: "",
    });
    expect(await row(input.loginId)).toMatchObject({
      name: "Renamed Person",
      address: "9 New Road",
      fines: 4.25,
      password: "password123",
    });

    await updateAccount(librarian, input.loginId, {
      name: "Renamed Person",
      address: "9 New Road",
      fines: 0,
      accountType: "librarian",
      password: "brandnew123",
    });
    expect(await row(input.loginId)).toMatchObject({ password: "brandnew123", accountType: "librarian", fines: 0 });
  });

  it("lets a librarian reduce or clear a fine but never increase it", async () => {
    const input = valid();
    await createAccount(librarian, input);
    await setFines(input.loginId, 6);
    const edit = (fines: number | string) =>
      updateAccount(librarian, input.loginId, { name: "Same", address: "1 St", fines, accountType: "patron" });

    await expect(edit(6.01)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(edit("50")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect((await row(input.loginId)).fines).toBe(6);

    await edit(6); // unchanged is fine
    await edit(2.5);
    expect((await row(input.loginId)).fines).toBe(2.5);
    await expect(edit(2.51)).rejects.toMatchObject({ code: "INVALID_INPUT" });

    await edit(0);
    expect((await row(input.loginId)).fines).toBe(0);
    await expect(edit(0.01)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect((await row(input.loginId)).fines).toBe(0);
  });

  it("rejects invalid edits without changing the account", async () => {
    const input = valid();
    await createAccount(librarian, input);
    const ok = { name: "X Y", address: "1 St", fines: 0, accountType: "patron" };

    for (const bad of [
      { ...ok, name: " " },
      { ...ok, fines: -1 },
      { ...ok, fines: 100 },
      { ...ok, fines: 1.234 },
      { ...ok, accountType: "admin" },
      { ...ok, password: "short" },
    ]) {
      await expect(updateAccount(librarian, input.loginId, bad)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    }
    await expect(updateAccount(librarian, "zz_lcs_test_missing", ok)).rejects.toMatchObject({ code: "ACCOUNT_NOT_FOUND" });
    expect(await row(input.loginId)).toMatchObject({ name: "New Person", fines: 0, password: "password123" });
  });

  it("stops a librarian changing their own account type", async () => {
    await expect(
      updateAccount(librarian, librarian, { name: "Self", address: "1 St", fines: 0, accountType: "patron" }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect((await row(librarian)).accountType).toBe("librarian");
  });

  it("denies patrons search, view and edit", async () => {
    await expect(searchAccounts(patron, "a")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(getAccount(patron, librarian)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      updateAccount(patron, librarian, { name: "Hacked", address: "x", fines: 0, accountType: "librarian" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("Delete account", () => {
  async function shelfAndCopy() {
    const shelf = await createShelf(50);
    const book = await createBook();
    const copy = await addCopyRow(book.id, shelf);
    return { book, copy };
  }

  it("deletes a user with nothing outstanding", async () => {
    const input = valid();
    await createAccount(librarian, input);

    await deleteAccount(librarian, input.loginId);

    expect(await row(input.loginId)).toBeUndefined();
  });

  it("refuses to delete a user who owes a fine and leaves the account unchanged", async () => {
    const input = valid();
    await createAccount(librarian, input);
    const pool = await getPool();
    await pool
      .request()
      .input("id", sql.VarChar(100), input.loginId)
      .query("UPDATE dbo.account SET fines = 3 WHERE loginID = @id");

    await expect(deleteAccount(librarian, input.loginId)).rejects.toMatchObject({
      code: "ACCOUNT_IN_USE",
      message: expect.stringContaining("$3"),
    });
    expect(await row(input.loginId)).toMatchObject({ fines: 3 });
  });

  it("refuses to delete a user with a book on loan or a hold", async () => {
    const { book, copy } = await shelfAndCopy();
    const borrower = await seedAccount("patron");
    await createLoan({ bookId: book.id, copyNumber: copy, patron: borrower, loanDate: "2090-01-01", dueDate: "2090-01-15" });
    await expect(deleteAccount(librarian, borrower)).rejects.toMatchObject({ code: "ACCOUNT_IN_USE" });
    expect(await row(borrower)).toBeDefined();

    const second = await shelfAndCopy();
    const waiter = await seedAccount("patron");
    await createHold({ bookId: second.book.id, copyNumber: second.copy, patron: waiter, holdDate: "2090-01-01", expirationDate: "2090-01-04" });
    await expect(deleteAccount(librarian, waiter)).rejects.toMatchObject({ code: "ACCOUNT_IN_USE" });
    expect(await row(waiter)).toBeDefined();
  });

  it("deletes a user whose only loans were already returned, along with that history", async () => {
    const { book, copy } = await shelfAndCopy();
    const past = await seedAccount("patron");
    await createLoan({ bookId: book.id, copyNumber: copy, patron: past, loanDate: "2090-01-01", dueDate: "2090-01-15", returnDate: "2090-01-05" });

    await deleteAccount(librarian, past);

    expect(await row(past)).toBeUndefined();
  });

  it("stops a librarian deleting themselves, reports missing users, and denies patrons", async () => {
    const target = valid();
    await createAccount(librarian, target);

    await expect(deleteAccount(librarian, librarian)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(deleteAccount(librarian, "zz_lcs_test_missing")).rejects.toMatchObject({ code: "ACCOUNT_NOT_FOUND" });
    await expect(deleteAccount(patron, target.loginId)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(deleteAccount(null, target.loginId)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    expect(await row(librarian)).toBeDefined();
    expect(await row(target.loginId)).toBeDefined();
  });
});
