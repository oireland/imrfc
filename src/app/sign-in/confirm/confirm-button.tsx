"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth/auth-client";
import type { EmailedSignIn } from "@/lib/auth/sign-in-confirm";
import { signInErrorMessage } from "@/lib/auth/sign-in-error";

// A button, not a link: only a real press spends the one-time code.
export function ConfirmButton({ email, code, next }: EmailedSignIn) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      {error && (
        <p role="alert" className="text-center text-sm text-destructive">
          {error} <Link href="/sign-in" className="underline">Back to sign in</Link>
        </p>
      )}
      <Button
        type="button"
        className="w-full"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          setError(null);
          const { error: failure } = await authClient.signIn.emailOtp({ email, otp: code });
          if (failure) {
            setError(signInErrorMessage(failure.code ?? "unknown"));
            setPending(false);
            return;
          }
          window.location.assign(next);
        }}
      >
        Sign in
      </Button>
    </>
  );
}
