import { describe, expect, it } from "vitest";
import { confirmPageUrl, signInFromConfirmParams } from "./sign-in-confirm";

const origin = "https://app.imrfc.co.uk";
const link = { email: "jo@example.com", code: "123456", next: "/events/1" };

describe("sign-in confirm page", () => {
  it("points the emailed link at a page on our site, not at an endpoint that spends the code", () => {
    const url = new URL(confirmPageUrl(origin, link));
    expect(url.origin).toBe(origin);
    expect(url.pathname).toBe("/sign-in/confirm");
  });

  it("round-trips the email, code and where to land", () => {
    const params = new URL(confirmPageUrl(origin, link)).searchParams;
    expect(signInFromConfirmParams(params)).toEqual(link);
  });

  it("only lands on a path on this site", () => {
    const params = new URLSearchParams({ email: "jo@example.com", code: "123456", next: "https://evil.example" });
    expect(signInFromConfirmParams(params)?.next).toBe("/");
  });

  it("has nothing to sign in with when the email or code is missing", () => {
    expect(signInFromConfirmParams(new URLSearchParams({ code: "123456" }))).toBeNull();
    expect(signInFromConfirmParams(new URLSearchParams({ email: "jo@example.com" }))).toBeNull();
  });
});
