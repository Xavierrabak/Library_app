import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requireLibrarian } from "@/lib/auth";
import { generateReport } from "@/lib/reports";
import { signSession, SESSION_COOKIE } from "@/lib/sessionToken";
import { proxy } from "@/proxy";

const mocks = vi.hoisted(() => ({
  getPool: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  getPool: mocks.getPool,
  sql: { Int: "Int", VarChar: "VarChar", Date: "Date" },
}));
vi.mock("@/lib/inventory", () => ({
  countShelf: vi.fn(),
  shelfLimit: vi.fn(),
}));

const librarian = { loginId: "librarian-1", accountType: "librarian" };
const patron = { loginId: "patron-1", accountType: "patron" };

let request: {
  input: ReturnType<typeof vi.fn>;
  query: ReturnType<typeof vi.fn>;
};
let inputs: Array<{ name: string; value: unknown }>;

function requestWithSession(path: string, token: string): NextRequest {
  const req = new NextRequest(`http://localhost${path}`);
  req.cookies.set(SESSION_COOKIE, token);
  return req;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("SESSION_SECRET", "permission-test-secret");
  inputs = [];
  request = {
    input: vi.fn(),
    query: vi.fn().mockResolvedValue({ recordset: [] }),
  };
  request.input.mockImplementation((name: string, _type: unknown, value: unknown) => {
    inputs.push({ name, value });
    return request;
  });
  mocks.getPool.mockResolvedValue({ request: () => request });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Permission Tests", () => {
  it("PM-07 permits librarians and denies patrons on patron-report routes", async () => {
    const librarianToken = await signSession(librarian.loginId, librarian.accountType);
    const patronToken = await signSession(patron.loginId, patron.accountType);
    const paths = [
      "/AdminDash/Reports",
      "/AdminDash/Reports/ReportViewer?reportType=patronOverview",
    ];

    for (const path of paths) {
      const librarianResponse = await proxy(requestWithSession(path, librarianToken));
      expect(librarianResponse.headers.get("x-middleware-next")).toBe("1");

      const patronResponse = await proxy(requestWithSession(path, patronToken));
      expect(patronResponse.status).toBe(307);
      expect(patronResponse.headers.get("location")).toBe("http://localhost/UserDash");
    }

    const unauthenticated = await proxy(new NextRequest("http://localhost/AdminDash/Reports"));
    expect(unauthenticated.status).toBe(307);
    expect(unauthenticated.headers.get("location")).toBe("http://localhost/");
  });

  it("PM-07 returns only the selected patron's report data", async () => {
    const account = {
      loginID: "patron-7",
      name: "Patron Seven",
      address: "7 Main Street",
      fines: 0,
      accountType: "patron",
    };
    request.query.mockImplementation(async (query: string) => ({
      recordset: query.includes("SELECT * FROM account") ? [account] : [],
    }));

    const report = await generateReport(
      "patronOverview",
      undefined,
      undefined,
      account.loginID,
    );

    expect(report.accountInfo).toEqual({
      loginId: account.loginID,
      name: account.name,
      address: account.address,
      fines: 0,
      accountType: "patron",
    });
    expect(report.loans).toEqual([]);
    expect(report.holds).toEqual([]);
    expect(report.returns).toEqual([]);
    expect(inputs.filter((input) => input.name === "id")).toHaveLength(4);
    expect(inputs.filter((input) => input.name === "id").every(
      (input) => input.value === account.loginID,
    )).toBe(true);
  });

  it("PM-07 reports a missing patron without returning another account", async () => {
    request.query.mockResolvedValue({ recordset: [] });

    await expect(
      generateReport("patronOverview", undefined, undefined, "missing-patron"),
    ).rejects.toMatchObject({ code: "ACCOUNT_NOT_FOUND" });
    expect(request.query).toHaveBeenCalledTimes(1);
  });

  it("server-side librarian checks reject missing, unknown, and patron accounts", async () => {
    await expect(requireLibrarian(null)).rejects.toMatchObject({
      code: "UNAUTHENTICATED",
      status: 401,
    });
    expect(mocks.getPool).not.toHaveBeenCalled();

    request.query.mockResolvedValueOnce({ recordset: [] });
    await expect(requireLibrarian("unknown-user")).rejects.toMatchObject({
      code: "UNAUTHENTICATED",
      status: 401,
    });

    request.query.mockResolvedValueOnce({ recordset: [{ accountType: "patron" }] });
    await expect(requireLibrarian(patron.loginId)).rejects.toMatchObject({
      code: "FORBIDDEN",
      status: 403,
    });

    request.query.mockResolvedValueOnce({ recordset: [{ accountType: "librarian" }] });
    await expect(requireLibrarian(librarian.loginId)).resolves.toBe(librarian.loginId);
  });
});
