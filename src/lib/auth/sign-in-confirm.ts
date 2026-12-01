// Mail scanners (Outlook Safe Links, Defender) GET every link in an email. So the emailed link
// goes to a page that only spends the one-time code when the person presses a button.

import { safeNextPath } from "./next-path";

/** Header the sign-in form sends with its code request, saying where to land; the emailed link carries it on. */
export const SIGN_IN_NEXT_HEADER = "x-sign-in-next";

export type EmailedSignIn = { email: string; code: string; next: string };

/** The emailed link: our /sign-in/confirm page carrying the email, code and where to land afterwards. */
export function confirmPageUrl(origin: string, { email, code, next }: EmailedSignIn): string {
  const confirm = new URL("/sign-in/confirm", origin);
  confirm.search = new URLSearchParams({ email, code, next }).toString();
  return confirm.toString();
}

/** What the confirm page's button signs in with, or null if the link is incomplete. */
export function signInFromConfirmParams(params: URLSearchParams): EmailedSignIn | null {
  const email = params.get("email");
  const code = params.get("code");
  if (!email || !code) return null;
  return { email, code, next: safeNextPath(params.get("next")) };
}
