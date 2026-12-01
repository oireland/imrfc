import { describe, expect, it } from "vitest";
import { signInEmail } from "./sign-in-email";

const url = "https://app.imrfc.co.uk/sign-in/confirm?email=jo%40example.com&code=123456&next=%2F";

describe("signInEmail", () => {
  it("has the sign-in link in both the text and a Clubhouse-styled button", () => {
    const email = signInEmail("123456", url);
    expect(email.text).toContain(url);
    expect(email.html).toContain(`<a href="${url.replace(/&/g, "&amp;")}"`);
    expect(email.html).toContain(">Sign in</a>");
    expect(email.html).toContain('src="cid:crest"');
  });

  // An iPhone home-screen app keeps its own cookies, so a link opened in Safari can't sign it in: typing the code can.
  it("shows the code to type into the app", () => {
    const email = signInEmail("123456", url);
    expect(email.text).toContain("123456");
    expect(email.html).toContain("123456");
  });

  // Gmail and iOS spot a code in the subject and offer "Copy code" / autofill without opening the email.
  it("puts the code first in the subject", () => {
    expect(signInEmail("123456", url).subject).toBe("123456 is your IMRFC sign-in code");
  });
});
