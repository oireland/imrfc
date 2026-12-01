/** Why a sign-in failed, in words for the person, from Better Auth's error code (a code that didn't work, or ?error= on the sign-in page). */
export function signInErrorMessage(error: string | undefined): string | null {
  if (!error) return null;
  if (error === "INVALID_OTP") return "That code isn't right. Check the email and try again.";
  if (error === "OTP_EXPIRED" || error === "TOO_MANY_ATTEMPTS") {
    return "That code has expired or been tried too many times. Ask for a new one.";
  }
  return "Something went wrong signing you in. Try again, or ask for a new code.";
}
