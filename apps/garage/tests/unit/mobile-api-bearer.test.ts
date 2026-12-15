import { describe, expect, it } from "vitest";
import { isBearerRequest, withoutCookies, withoutSessionToken } from "@bms-carvolf/core/server/auth/bearer";

describe("bearer request helpers (mobile API)", () => {
  it("recognises only a non-empty Bearer authorization", () => {
    expect(isBearerRequest(new Headers({ authorization: "Bearer abc.def" }))).toBe(true);
    expect(isBearerRequest(new Headers({ authorization: "bearer abc.def" }))).toBe(true);
    expect(isBearerRequest(new Headers({ authorization: "Bearer " }))).toBe(false);
    expect(isBearerRequest(new Headers({ authorization: "Basic dXNlcjpwYXNz" }))).toBe(false);
    expect(isBearerRequest(new Headers({ cookie: "cvbms-local.session_token=abc" }))).toBe(false);
  });

  it("drops cookies so a bearer request is identified by its token alone", () => {
    const h = withoutCookies(new Headers({ authorization: "Bearer t.s", cookie: "a=1", "x-carvolf-garage": "g" }));
    expect(h.get("cookie")).toBeNull();
    expect(h.get("authorization")).toBe("Bearer t.s");
    expect(h.get("x-carvolf-garage")).toBe("g");
  });

  it("strips the session token header from browser auth responses", () => {
    const res = new Response("{}", {
      status: 200,
      headers: { "set-auth-token": "secret.sig", "access-control-expose-headers": "x-request-id, set-auth-token", "set-cookie": "s=1; HttpOnly" },
    });
    const out = withoutSessionToken(res);
    expect(out.headers.get("set-auth-token")).toBeNull();
    expect(out.headers.get("access-control-expose-headers")).toBe("x-request-id");
    expect(out.headers.get("set-cookie")).toBe("s=1; HttpOnly");
    expect(out.status).toBe(200);
  });

  it("leaves responses without a token untouched", () => {
    const res = new Response("{}", { status: 401 });
    expect(withoutSessionToken(res)).toBe(res);
  });
});
