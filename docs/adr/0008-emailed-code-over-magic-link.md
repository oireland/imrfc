# Email sign-in sends a code, not only a magic link

Email sign-in uses Better Auth's email OTP plugin instead of its magic-link plugin. The email carries a 6-digit code and a link. Typing the code into the sign-in page signs in whatever browser or app the person typed it into. The link signs in the browser the email opens in. Both use the same one-time code, which works for 10 minutes and allows 3 wrong tries.

We changed because iPhone users who added the app to their home screen were asked to sign in on every visit. On iOS a home-screen web app keeps its own cookies, apart from Safari. A magic link always opens in Safari, or in the mail app's own browser, so the session landed there and never reached the home-screen app. Apple gives websites no way to send a link into a home-screen web app. A code works because the person types it where they already are.

The link still goes to `/sign-in/confirm`, which only spends the code when the person presses its button. Mail scanners (Outlook Safe Links, Defender) fetch every link in an email, and without that page they would use up the code. The page the person was heading for travels with the code request in the `x-sign-in-next` header, so the emailed link lands them on the shared Event they followed.

Sessions now last 90 days from the last visit, up from Better Auth's 7-day default. Members often go more than a week between visits, so they were signed out each time.

## Considered options

- **Keep the magic link and make its token short enough to type:** a magic-link token is looked up by itself, with no email and no try limit. A short one could be guessed across everyone's outstanding links.
- **Poll from the app until the link is opened elsewhere:** the app waits while the person opens the link in Safari, then picks up the session. It needs a pending-request table and polling, and is more code for the same result.
- **Google only:** some members have no Google account, or don't want to use it.

## Consequences

- Magic-link emails sent before the change stop working; the confirm page says the link looks incomplete, and people ask for a new code.
- Accounts created through the magic link are found by email, so nobody gets a second account.
- The code shows in the email's preview text, so it can appear on a lock screen. Most sign-in codes work the same way, and the code only lasts 10 minutes.
