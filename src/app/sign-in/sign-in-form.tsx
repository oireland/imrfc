"use client";

import { REGEXP_ONLY_DIGITS } from "input-otp";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { authClient } from "@/lib/auth/auth-client";
import { SIGN_IN_NEXT_HEADER } from "@/lib/auth/sign-in-confirm";
import { signInErrorMessage } from "@/lib/auth/sign-in-error";

export function SignInForm({ next }: { next: string }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const alert = error && (
    <p role="alert" className="text-sm text-destructive">
      {error}
    </p>
  );

  if (sent) {
    return (
      <form
        ref={formRef}
        className="flex flex-col gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          if (pending) return;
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
        <p className="text-sm text-muted-foreground">
          We&apos;ve emailed you a code. Type it here, or tap the link in the email.
        </p>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="code">Code</Label>
          <InputOTP
            id="code"
            required
            maxLength={6}
            pattern={REGEXP_ONLY_DIGITS}
            autoComplete="one-time-code"
            value={code}
            onChange={setCode}
            onComplete={() => formRef.current?.requestSubmit()}
          >
            <InputOTPGroup>
              {[0, 1, 2, 3, 4, 5].map((index) => (
                <InputOTPSlot key={index} index={index} className="size-11 text-lg" />
              ))}
            </InputOTPGroup>
          </InputOTP>
        </div>
        {alert}
        <Button type="submit" className="w-full" disabled={pending}>
          Sign in
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="w-full"
          onClick={() => {
            setSent(false);
            setCode("");
            setError(null);
          }}
        >
          Get a new code
        </Button>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Button
        type="button"
        variant="outline"
        className="w-full"
        onClick={() => authClient.signIn.social({ provider: "google", callbackURL: next })}
      >
        Continue with Google
      </Button>

      <div className="flex items-center gap-2">
        <Separator className="flex-1" />
        <span className="text-xs text-muted-foreground">or</span>
        <Separator className="flex-1" />
      </div>

      <form
        className="flex flex-col gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          setPending(true);
          setError(null);
          try {
            const { error: failure } = await authClient.emailOtp.sendVerificationOtp(
              { email, type: "sign-in" },
              { headers: { [SIGN_IN_NEXT_HEADER]: next } },
            );
            if (failure) throw new Error(failure.message);
            setSent(true);
          } catch {
            setError("We couldn't send that email. Check the address and try again in a moment.");
          } finally {
            setPending(false);
          }
        }}
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            required
            placeholder="you@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        {alert}
        <Button type="submit" className="w-full" disabled={pending}>
          Email me a sign-in code
        </Button>
      </form>
    </div>
  );
}
