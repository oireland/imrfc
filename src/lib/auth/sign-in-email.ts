import { emailLayout } from "../messaging/email-layout";

const footnote = "The code and link work once, for the next 10 minutes. If you didn't ask to sign in, ignore this email.";

/**
 * The sign-in email, in the Clubhouse layout: a code to type into the app, and a link for the browser.
 * The code is what signs in an iPhone home-screen app, which keeps its own cookies apart from Safari.
 */
export function signInEmail(code: string, url: string): { subject: string; text: string; html: string } {
  return {
    subject: `${code} is your IMRFC sign-in code`,
    text: [`Sign in here: ${url}`, "", `Or type this code in the app: ${code}`, "", footnote].join("\n"),
    html: emailLayout({
      preview: `Your sign-in code is ${code}`,
      eyebrow: "Sign in",
      heading: `Your code is ${code}`,
      paragraphs: ["Type the code in the app, or tap the button to sign in here."],
      button: { label: "Sign in", href: url },
      footnote,
    }),
  };
}
