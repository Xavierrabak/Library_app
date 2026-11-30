import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE as logout, POST as login } from "@/app/api/session/route";
import { ProfileMenu } from "@/app/_components/ProfileMenu";
import { GET as getLiveCirculation } from "@/app/api/circulation/live/route";
import { proxy } from "@/proxy";
import {
  SESSION_COOKIE,
  SESSION_COOKIE_OPTIONS,
  SESSION_IDLE_TIMEOUT_SECONDS,
  signSession,
  verifySession,
} from "@/lib/sessionToken";

const mocks = vi.hoisted(() => ({
  cookies: vi.fn(),
  verifyLogin: vi.fn(),
  getProfile: vi.fn(),
  getPatronView: vi.fn(),
  listCopies: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies: mocks.cookies }));
vi.mock("@/lib/session", () => ({
  verifyLogin: mocks.verifyLogin,
  getProfile: mocks.getProfile,
}));
vi.mock("@/lib/circulationDb", () => ({
  getPatronView: mocks.getPatronView,
  listCopies: mocks.listCopies,
  borrowBook: vi.fn(),
  holdBook: vi.fn(),
  renewBook: vi.fn(),
  returnBook: vi.fn(),
  payFine: vi.fn(),
  getFineBalance: vi.fn(),
}));
vi.mock("@/app/_components/ProfileDropdown", () => ({ ProfileDropdown: () => null }));

const librarian = {
  loginId: "librarian-1",
  name: "Library Staff",
  accountType: "librarian",
};
const patron = {
  loginId: "patron-1",
  name: "Library Patron",
  accountType: "patron",
};

let now: number;
let cookieStore: {
  get: ReturnType<typeof vi.fn>;
  set: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
};

function loginRequest(loginID: unknown, password: unknown): Request {
  return new Request("http://localhost/api/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ loginID, password }),
  });
}

function protectedRequest(path: string, token?: string): NextRequest {
  const request = new NextRequest(`http://localhost${path}`);
  if (token) request.cookies.set(SESSION_COOKIE, token);
  return request;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("SESSION_SECRET", "test-session-secret");
  now = Date.parse("2026-01-01T00:00:00.000Z");
  vi.spyOn(Date, "now").mockImplementation(() => now);
  cookieStore = {
    get: vi.fn(),
    set: vi.fn(),
    delete: vi.fn(),
  };
  mocks.cookies.mockResolvedValue(cookieStore);
  mocks.listCopies.mockResolvedValue([]);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("Authentication", () => {
  it.each([
    ["AU-01", librarian],
    ["AU-02", patron],
  ])("%s logs in with the correct role and starts a signed session", async (_caseId, profile) => {
    mocks.verifyLogin.mockResolvedValue(profile);

    const response = await login(loginRequest(` ${profile.loginId} `, "valid-password"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true, accountType: profile.accountType });
    expect(mocks.verifyLogin).toHaveBeenCalledWith(profile.loginId, "valid-password");
    expect(cookieStore.set).toHaveBeenCalledWith(
      SESSION_COOKIE,
      expect.any(String),
      SESSION_COOKIE_OPTIONS,
    );
    const token = cookieStore.set.mock.calls[0][1] as string;
    expect(await verifySession(token)).toEqual({
      loginId: profile.loginId,
      accountType: profile.accountType,
    });
  });

  it.each(["wrong password", "unknown username"])(
    "AU-03 rejects %s with the same safe error and no session",
    async () => {
      mocks.verifyLogin.mockResolvedValue(null);

      const response = await login(loginRequest("someone", "incorrect"));

      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({
        ok: false,
        error: "Incorrect username or password.",
      });
      expect(cookieStore.set).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["blank username", "   ", "valid-password"],
    ["blank password", "patron-1", "   "],
  ])("AU-03 rejects a %s before checking credentials", async (_case, loginID, password) => {
    const response = await login(loginRequest(loginID, password));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      error: "Enter your username and password.",
    });
    expect(mocks.verifyLogin).not.toHaveBeenCalled();
    expect(cookieStore.set).not.toHaveBeenCalled();
  });

  it("AU-04 logs out, blocks protected pages, and permits a fresh login", async () => {
    mocks.verifyLogin.mockResolvedValue(patron);
    await login(loginRequest(patron.loginId, "valid-password"));
    const oldToken = cookieStore.set.mock.calls[0][1] as string;

    const response = await logout();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(cookieStore.delete).toHaveBeenCalledWith(SESSION_COOKIE);

    const blockedPage = await proxy(protectedRequest("/Account"));
    expect(blockedPage.status).toBe(307);
    expect(blockedPage.headers.get("location")).toBe("http://localhost/");

    now += 1_000;
    await login(loginRequest(patron.loginId, "valid-password"));
    const newToken = cookieStore.set.mock.calls[1][1] as string;
    expect(newToken).not.toBe(oldToken);
    expect(await verifySession(newToken)).toMatchObject({ loginId: patron.loginId });
  });

  it("AU-01/AU-02 displays the profile belonging to the signed-in user", async () => {
    for (const profile of [librarian, patron]) {
      const token = await signSession(profile.loginId, profile.accountType);
      cookieStore.get.mockReturnValue({ value: token });
      mocks.getProfile.mockResolvedValue(profile);

      const menu = await ProfileMenu();

      expect(mocks.getProfile).toHaveBeenLastCalledWith(profile.loginId);
      expect(menu).toMatchObject({ props: { profile } });
    }
  });

  it("AU-05 keeps sessions separate and refreshes the idle window during use", async () => {
    const librarianToken = await signSession(librarian.loginId, librarian.accountType);
    const patronToken = await signSession(patron.loginId, patron.accountType);

    now += 5 * 60 * 1_000;
    const librarianResponse = await proxy(
      protectedRequest("/AdminDash", librarianToken),
    );
    const patronResponse = await proxy(protectedRequest("/Account", patronToken));

    const refreshedLibrarian = librarianResponse.cookies.get(SESSION_COOKIE)?.value;
    const refreshedPatron = patronResponse.cookies.get(SESSION_COOKIE)?.value;
    expect(await verifySession(refreshedLibrarian)).toMatchObject({
      loginId: librarian.loginId,
      accountType: "librarian",
    });
    expect(await verifySession(refreshedPatron)).toMatchObject({
      loginId: patron.loginId,
      accountType: "patron",
    });
    expect(refreshedLibrarian).not.toBe(refreshedPatron);
  });

  it("AU-05 expires an idle session after 30 minutes", async () => {
    const token = await signSession(patron.loginId, patron.accountType);

    now += (SESSION_IDLE_TIMEOUT_SECONDS - 1) * 1_000;
    const activeResponse = await proxy(protectedRequest("/Account", token));
    const refreshedToken = activeResponse.cookies.get(SESSION_COOKIE)?.value;
    expect(refreshedToken).toBeDefined();
    expect(activeResponse.cookies.get(SESSION_COOKIE)?.maxAge).toBe(SESSION_IDLE_TIMEOUT_SECONDS);

    now += SESSION_IDLE_TIMEOUT_SECONDS * 1_000;
    expect(await verifySession(refreshedToken)).toBeNull();
    const expiredResponse = await proxy(protectedRequest("/Account", refreshedToken));
    expect(expiredResponse.status).toBe(307);
    expect(expiredResponse.headers.get("location")).toBe("http://localhost/");
  });

  it("AU-06 restricts librarian routes and protected pages by role", async () => {
    const patronToken = await signSession(patron.loginId, patron.accountType);
    const librarianToken = await signSession(librarian.loginId, librarian.accountType);

    expect((await proxy(protectedRequest("/Account", patronToken)).then((r) => r.status))).toBe(200);

    const patronPage = await proxy(protectedRequest("/AdminDash", patronToken));
    expect(patronPage.status).toBe(307);
    expect(patronPage.headers.get("location")).toBe("http://localhost/UserDash");

    const patronApi = await proxy(
      protectedRequest("/api/librarian/books", patronToken),
    );
    expect(patronApi.status).toBe(403);
    expect(await patronApi.json()).toMatchObject({ code: "FORBIDDEN" });

    for (const path of ["/AdminDash", "/api/librarian/books", "/api/librarian/next-day"]) {
      const response = await proxy(protectedRequest(path, librarianToken));
      expect(response.headers.get("x-middleware-next")).toBe("1");
    }

    const unauthenticatedApi = await proxy(protectedRequest("/api/librarian/books"));
    expect(unauthenticatedApi.status).toBe(401);
  });

  it("AU-06 ignores a requested account ID when a patron is signed in", async () => {
    const token = await signSession(patron.loginId, patron.accountType);
    mocks.getPatronView.mockImplementation(async (loginId: string) => ({ loginId }));

    const request = new Request(
      "http://localhost/api/circulation/live?loginId=another-patron",
      { headers: { cookie: `${SESSION_COOKIE}=${token}` } },
    );
    const response = await getLiveCirculation(request);

    expect(mocks.getPatronView).toHaveBeenCalledWith(patron.loginId);
    expect(await response.json()).toMatchObject({ patron: { loginId: patron.loginId } });
  });
});
