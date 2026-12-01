import { describe, expect, it } from "vitest";
import { signInErrorMessage } from "./sign-in-error";

describe("signInErrorMessage", () => {
  it("says a mistyped code is wrong", () => {
    expect(signInErrorMessage("INVALID_OTP")).toMatch(/isn't right/);
  });

  it("says an expired or over-tried code needs a new one", () => {
    expect(signInErrorMessage("OTP_EXPIRED")).toMatch(/new one/);
    expect(signInErrorMessage("TOO_MANY_ATTEMPTS")).toMatch(/new one/);
  });

  it("falls back to a general message for any other error", () => {
    expect(signInErrorMessage("failed_to_create_session")).toMatch(/Something went wrong/);
  });

  it("has nothing to say without an error", () => {
    expect(signInErrorMessage(undefined)).toBeNull();
  });
});
