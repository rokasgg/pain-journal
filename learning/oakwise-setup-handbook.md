# Oakwise setup handbook

A plain-language guide to everything we set up around the app, written so future-you can sit down, read it, and remember how it all fits together. It has **no secrets** in it. Real keys live in Supabase, EAS and your password manager (see section 12).

Written 9 December 2026.

---

## 1. The big picture

The app on the phone doesn't do everything alone. Several services each do one job:

| Service | Its one job | Where you manage it |
|---|---|---|
| **The app** (Expo / React Native) | What the user sees and taps | this repo |
| **Supabase** | Accounts (login), the database, and "edge functions" (small programs on a server) | supabase.com dashboard |
| **Anthropic (Claude)** | Writes the AI summaries and answers. Only your server talks to it, never the phone | console.anthropic.com |
| **Apple** | Distributes the app (TestFlight / App Store), signs people in with Apple, takes payments | App Store Connect + developer.apple.com |
| **RevenueCat** | Keeps track of who has paid for Premium, so you don't talk to Apple's payment system directly | app.revenuecat.com |
| **Resend** | Sends the emails that carry sign-up and password-reset codes | resend.com |
| **Sentry** | Tells you when the app crashes (never receives anything the user typed) | sentry.io |
| **EAS (Expo)** | Builds the app in the cloud and uploads it to Apple | expo.dev |
| **Hostinger** | Where you bought the domain `oakwise.eu` and its DNS settings | hpanel.hostinger.com |
| **GitHub Pages** | Hosts the public privacy policy page | repo `oakwise-site` |

**How a Premium purchase flows:** user taps buy → Apple charges them → RevenueCat learns about it → RevenueCat calls your Supabase `revenuecat-webhook` function → that writes a row in the `subscriptions` table → the app and the AI functions check that row (or ask RevenueCat directly) to decide what is unlocked.

**How a login flows:** user enters email → Supabase asks Resend to send a 6-digit code → user types the code in the app → Supabase says "verified" → the app gets a session.

---

## 2. Names and identifiers (the things that must match)

Many failures in this kind of work are one tiny mismatch. These must be identical everywhere:

| Thing | Value | Used in |
|---|---|---|
| App name | Oakwise | `app.json`, App Store |
| Bundle ID | `com.rokas.oakwise` | `app.json`, Apple developer portal, App Store Connect, RevenueCat app, `APPLE_CLIENT_ID` secret |
| Subscription products | `com.rokas.oakwise.premium.monthly` and `.annual` | App Store Connect, RevenueCat |
| Entitlement | `oakwise_premium` | RevenueCat, `src/lib/premium.ts`, `supabase/functions/_shared/entitlement.ts` |
| Domain | `oakwise.eu` | Hostinger, privacy page, Resend (sending from `mail.oakwise.eu`) |
| Privacy URL | `https://oakwise.eu/privacy/` | `src/constants/app.ts`, App Store Connect |

If something "silently does nothing", check these first.

---

## 3. Email codes (Supabase + Resend + your domain)

**Goal:** sign-up and reset use a code typed in the app, not a link (links need "deep link" setup and are fragile).

**What we did**
1. **Supabase templates** (Authentication → Email Templates): "Confirm sign up" and "Reset password" use `{{ .Token }}` (the code) instead of the link variable. Without this, Supabase sends a link.
2. **Code length:** Supabase defaults to 8 digits. We set it to **6** to match the app's input.
3. **Why Resend:** Supabase's built-in email sender only allows about 2 emails an hour and only to your own team. It's for testing. Real users need your own sender.
4. **Domain:** you bought `oakwise.eu` so emails come from your name, not a random address.
5. **Resend sends from `mail.oakwise.eu`** (a subdomain). Resend gave you DNS records to add at Hostinger so receivers can trust the mail: a DKIM record (`resend._domainkey.mail`) and two CNAMEs (`send.mail`, `rsend.mail`). Resend shows **Verified** when these are right.
6. **Supabase SMTP** (Authentication → SMTP): host `smtp.resend.com`, port 465, user `resend`, password = a Resend API key, sender = an address on the verified domain.

**What to remember**
- If emails don't arrive: check Resend → Logs, spam folder, and that the domain still shows Verified.
- The words in the template matter: `{{ .Token }}` is the code.
- The email content has a Lithuanian and an English version, chosen by the user's language.

---

## 4. Domain and DNS (Hostinger)

**What DNS is:** a phone book. "oakwise.eu" → which server. Each line in it is a record.

| Record type | What it does |
|---|---|
| **A** | Points a name to an IP address (a server) |
| **CNAME** | Says "this name is another name for that one" |
| **TXT** | A note anyone can read, used for email trust (SPF, DKIM, DMARC) |
| **MX** | Says where email for the domain is delivered |

**Our current setup**
- `oakwise.eu` has **four A records** pointing to GitHub's servers (`185.199.108.153`, `.109.153`, `.110.153`, `.111.153`) so the privacy page is served by GitHub Pages.
- `www` is a CNAME to the domain.
- **Resend's records** (the ones with `.mail`) live next to them. They are separate, so they don't interfere.

**Rules for future me**
- Before deleting any DNS record, take a screenshot first.
- Don't touch Resend's records (`resend._domainkey.mail`, `send.mail`, `rsend.mail`), the `_dmarc` record, or `MX`/`TXT` records on `@` unless you know why.
- DNS changes can take minutes to hours. HTTPS on GitHub Pages can take up to a day to switch on.
- A domain is only an **address**. Hosting (where files live) is separate. We used GitHub Pages because it's free.

---

## 5. Sign in with Apple

**Goal:** the user taps "Continue with Apple" and is signed in, with no password.

**How it works**
1. The app asks Apple for a sign-in, including a random **nonce** (a one-time safety number) so a stolen token can't be reused.
2. Apple returns an **identity token**. The app gives it to Supabase, which checks it and creates or finds the user.
3. Apple only gives the person's **name on their very first sign-in**. The app saves it right then or it's gone.
4. If the user picked **Hide My Email**, Apple gives a relay address (`…@privaterelay.appleid.com`). The app shows a friendly label instead.
5. **Same email, same person:** if a user already has a confirmed email account and signs in with Apple using the same real email, Supabase links them into one account. With Hide My Email, the email differs, so it's a separate account.

**Deleting an account (Apple requires this to work)**
- Apple rules say you must **revoke** the user's Apple tokens when the account is deleted.
- Our first idea (ask Apple's sign-in sheet again at delete time) **failed on iOS** (it returned "cancelled" even after tapping continue).
- **What works:** at every Apple sign-in, the app sends a one-time code to the **`apple-link`** function, which trades it for a long-lived **refresh token** and stores it in the `apple_tokens` table. At deletion, **`delete-account`** uses that stored token to revoke the link with Apple, before deleting anything. No second sheet.
- If an account has no stored token (it signed in before this existed), the app says: sign out, sign in with Apple once more, then delete.

**Secrets this needs (Supabase secrets, never in the app):**
`APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_CLIENT_ID` (= the bundle ID), `APPLE_PRIVATE_KEY` (the whole `.p8` file text).

**Keys and `.p8` files**
- The **Sign in with Apple key** is a `.p8` file from developer.apple.com → Keys. **Apple lets you download it once.** Keep it in a password manager. If lost, create a new key (new Key ID) and set the secrets again.
- Setting a secret from a file: `supabase secrets set APPLE_PRIVATE_KEY="$(cat /path/to/AuthKey_XXXX.p8)"`. Use the real path, no `<` `>` brackets.

---

## 6. The Apple side

**Two portals, don't mix them up**
- **developer.apple.com** (Certificates, Identifiers & Profiles): the **App ID** (bundle ID) and its **capabilities** (Sign in with Apple, HealthKit, Push Notifications), and keys.
- **App Store Connect** (appstoreconnect.apple.com): the **app record**, TestFlight, subscriptions, privacy forms, review.

**Setup order we used:** make the bundle ID and capabilities → create the app record in App Store Connect → create the subscription group and products → upload builds to TestFlight.

**Different kinds of `.p8` keys (don't confuse them)**

| Key | Where | Purpose |
|---|---|---|
| Sign in with Apple key | developer.apple.com → Keys | Your Supabase functions talk to Apple (revoke tokens) |
| In-App Purchase key | App Store Connect → Users and Access → Integrations | RevenueCat verifies subscriptions |
| App Store Connect API key | same Integrations page | `eas submit` uploads builds without your password |

**API key roles (App Store Connect API key)**
- **Admin**: everything. **App Manager**: apps, builds, TestFlight, metadata (enough for EAS). **Developer**: builds and TestFlight only. Others (Marketing, Sales, Finance, Customer Support) are for reports and reviews.
- Rule: give a tool only the role it needs.

**The app record's Apple ID** (a number, in App Information) goes into `eas.json` as `ascAppId`. It must be the **Oakwise** record, not an old app.

**TestFlight**
- **Internal group:** people on your App Store Connect team, up to 100. No review. Enable *automatic distribution* so new builds arrive on their own.
- **External group:** outside testers, up to 10,000. The first build goes through Apple's Beta App Review and needs the privacy policy URL and the App Privacy answers.
- **Individual testers** apply to one build only. Prefer groups.

**Subscriptions in App Store Connect**
- One **subscription group**, two products (monthly, yearly), a **7-day free introductory offer** on each (Apple's menu calls it "1 week"), prices, a localized display name and description (description limit 55 characters, display name 30), a group display name, and later a **review screenshot** of the paywall.
- The product ID can't be changed or reused after creation.
- Until everything is filled in, including the review screenshot, the status reads **Prepare for Submission** (older wording: "Missing Metadata"). Apple most likely won't hand such a product to the app, so complete it before you test purchases. Confirm once the agreement is Active.
- **No product works at all until the Paid Apps Agreement is Active** (see "Getting paid" below). Before that, the app gets zero packages and shows "Purchases aren't available in this build".
- The in-app text says "7 days" in a few places (Settings row, locked cards). **The App Store offer must stay exactly 1 week.** The paywall itself reads the real length.

### Getting paid: agreements, bank, tax, EU trader (App Store Connect → Business)

You can't sell anything, not even test the paywall, until the money side is set up. Do it early because Apple takes about a day.

| Step | What it is | Notes |
|---|---|---|
| **Legal entity** | Your name and address as a seller | Apple asks you to check it before you can sign the agreement (banner "Edit Legal Entity") |
| **Paid Apps Agreement** | The contract for paid apps and subscriptions | Status goes **New → Active**. The Free Apps Agreement being Active is not enough |
| **Bank account** | Where Apple pays you | Lithuanian IBAN: `LT` + 2 check digits + 5-digit bank code + **11-digit account number**. In Apple's form, "Banko kodas" is the 5-digit code and "Account Number" is the last 11 digits of the IBAN. Revolut works (use the EUR account). Takes up to 24 hours to process, and during that time other banking/tax edits are locked |
| **Tax form** | The **US form is mandatory for everyone** (Apple is a US company). For a Lithuanian individual it's the non-US-person form (W-8BEN style). Don't tick Brazil/Mexico | If the Add button is grey, the bank update is probably still processing: wait and retry |
| **EU trader declaration** (DSA) | Whether you act as a business | Without it the app is not offered in the EU. A trader's address, phone and email are shown **publicly** on the App Store page in the EU. Charging subscriptions normally means trader. Which contact details to show is your choice. It doesn't block testing, but it is needed before release |

**Signing the agreement links your legal entity, bank and tax details to this Apple account.** If you plan to move the app to another account later, Apple allows an app transfer, but it's easiest before there are paying subscribers. Tax and registration questions (for example whether selling subscriptions needs a registered activity in Lithuania) are for an accountant, not for Apple's form.

**Symptoms when it's not ready**
- Paywall says "Purchases aren't available in this build": RevenueCat got no products from Apple.
- RevenueCat → Products shows **"Could not check"** next to the App Store products: Apple isn't serving them yet (agreement not Active, or metadata incomplete).
- Not a code or key problem. Check the agreement and the subscription statuses first.

**Account type:** you're an individual developer for now, so your name shows on the App Store. Moving to a company later means an app transfer or a type change. Decide before you submit for review if you can.

---

## 7. Building and shipping the app (EAS)

**Two kinds of builds**
- **Development build** (`--profile development`): has the developer menu, connects to Metro (`npx expo start --dev-client`). For daily coding. Uses RevenueCat's **Test Store** key (`test_…`) so purchases are simulated.
- **Production build** (`--profile production`): the real thing that goes to TestFlight and the App Store. Uses the **`appl_…`** key. The app refuses a `test_` key in release builds on purpose.

**Where settings come from:** `eas.json` → `build.production.env`. It holds the Supabase URL, the anon key (public by design), the Sentry DSN and the RevenueCat `appl_` key. `SENTRY_AUTH_TOKEN` is an **EAS secret** (not in the file).

**The steps**
1. `eas build --profile production --platform ios` (15 to 30 minutes, you can close the terminal).
2. `eas submit --platform ios --latest` (uploads to App Store Connect).
3. Wait for Apple's processing email (10 to 30 minutes), then install from the TestFlight app.

**Things we hit**
- Apple login error "The first argument must be of type string…": the EAS CLI was out of date. Fix: `npm install -g eas-cli` or run with `npx eas-cli@latest`.
- "Set up push notifications?" → **No**. The app only uses local reminders, not remote push.
- "Select the App Store Connect API key": choose **Add a new key** and let EAS generate one.
- Changing JavaScript only needs a reload on a dev build. Changing a native module or `app.json` plugin needs a **new build**.
- Each build counts toward your EAS plan. Batch changes before building.

---

## 8. Premium (RevenueCat)

**Setup in order**
1. **App** in RevenueCat for `com.rokas.oakwise` (the App Store type). It gives a public key `appl_…`.
2. **Upload** the In-App Purchase key (Key ID + Issuer ID).
3. **Products:** the two product IDs, under the Oakwise app.
4. **Entitlement** `oakwise_premium`: attach the products. Entitlement = "the thing the user has paid for".
5. **Offering** `default` (marked **Current**) with two packages, Monthly (`$rc_monthly`) and Annual (`$rc_annual`).
   - A package can hold **one product per app**. Each package holds both the Test Store product (for dev builds) and the real App Store product (for TestFlight). That's why one offering works for both.
6. **Webhook** (Integrations → Webhooks): URL `…/functions/v1/revenuecat-webhook` on your Supabase project, with an `Authorization: Bearer <secret>` header. "Send test event" should return 200.
7. **Secret API key (V1)**: copy into Supabase as `REVENUECAT_SECRET_KEY`. The server uses it to double-check a subscription when the webhook is late.

**Supabase side**
```
supabase secrets set REVENUECAT_WEBHOOK_SECRET=...
supabase secrets set REVENUECAT_SECRET_KEY=...
supabase functions deploy revenuecat-webhook --no-verify-jwt
```
`--no-verify-jwt` is only for this function: RevenueCat has no Supabase login, so it uses the Bearer secret instead.
The AI functions and `delete-account` must be **redeployed** after changes to shared code (like the entitlement name).

**Keys: which one where**
- `test_…` (Test Store): your local `.env`, dev builds only.
- `appl_…` (public SDK key): `eas.json`, preview and production. It's public by design.
- `sk_…` (secret): Supabase secret only. Never in the app or in git.

**Product rules (decided, don't change without thinking)**
- Never paywall the daily habit (check-ins, flare-ups, reminders, training logs). Charge for insight.
- Data is never deleted when Premium lapses. The UI just locks.
- The free trial is only shown when the offer is free, its length is known, **and** this Apple ID is eligible (RevenueCat checks). A returning user sees plain "Continue".
- The reminder before the trial ends is best-effort, so the screen says "Trial ends soon" and doesn't promise a reminder.

**Testing purchases**
- Real purchases need a **TestFlight build** and a **Sandbox Apple Account** (create a tester in App Store Connect → Users and Access → Sandbox, then sign in at iPhone Settings → Developer → Sandbox Apple Account).
- In sandbox, subscription time runs fast (a 7-day trial passes in minutes).
- The dev build can only buy Test Store products.

---

## 9. Privacy policy and GDPR

- Health data is "special category" under GDPR. You need a privacy policy, a legal basis (explicit consent), and a way to delete data (Settings → Delete account).
- **The policy** is a single static page at `https://oakwise.eu/privacy/`. Its source is `legal/privacy.html` (and `.md`) in this repo. The **live copy** is in the separate public repo `oakwise-site` (`privacy/index.html`), served by GitHub Pages. **Why a separate repo:** GitHub Pages needs a public repo, and this one holds your code.
- **To change the policy:** edit it in `oakwise-site`, push, and wait a minute. Keep `legal/` here in sync.
- **Keep it true:** whenever you add a new service that sees user data (analytics, a new AI feature, a new SDK), update the policy **and** the App Privacy form.
- **App Privacy form** (App Store Connect, still to do before submitting): every data type listed is "linked to you" and **not used for tracking**: Email, Name, Health, Fitness, Other User Content (notes, chat), User ID, Purchase History, Crash Data. Add anything RevenueCat's own privacy guide lists.
- **The AI rule:** before health data goes to a third-party AI, the user must be told what is sent, who receives it and why, and agree. The onboarding AI question and the Settings switch do this.
- **Money and status:** the controller is you personally for now. Check the unemployment benefit and tax implications with the right office (Užimtumo tarnyba, Sodra, VMI, an accountant) before quitting your job or registering a business.

---

## 10. Secrets: what lives where

| Secret | Lives in | Never in |
|---|---|---|
| Supabase service role / `ANTHROPIC_API_KEY` | Supabase secrets | app, git |
| `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_CLIENT_ID`, `APPLE_PRIVATE_KEY` | Supabase secrets | app, git, chat |
| `REVENUECAT_SECRET_KEY`, `REVENUECAT_WEBHOOK_SECRET` | Supabase secrets (+ the webhook header in RevenueCat) | app, git, chat |
| `SENTRY_AUTH_TOKEN` | EAS secret | git |
| Resend API key | Supabase SMTP settings | git |
| The `.p8` files | your password manager | git (they can sit in a Desktop folder only until you move them) |
| Public/anon keys (Supabase anon, `appl_…`, Sentry DSN) | `eas.json`, `.env` | fine to be in the app |

**Useful commands**
- `supabase secrets list` shows secret **names** (and hashes), never values.
- `supabase functions deploy <name>` after any function code change (secrets don't need a redeploy).
- Never paste a secret into a chat, an email or a screenshot. If you did, rotate it.

---

## 11. Gotchas and lessons (read these twice)

1. **A template that sends a link isn't broken, it's just the default.** Change it to `{{ .Token }}`.
2. **Two codes lengths:** if the email code and the app input disagree (8 vs 6), the user can never finish.
3. **Dashboard edits aren't in git.** Supabase secrets, templates, RevenueCat and App Store Connect settings are not versioned. This handbook is where you remember them.
4. **A product ID is forever.** Name it carefully.
5. **Entitlement ID must match in three places** (RevenueCat, app, server). A mismatch means paid users get nothing.
6. **Test keys can't ship.** `test_…` only simulates. The app blocks it in release builds. Use `appl_…` for TestFlight.
7. **iOS is picky about native sheets.** Opening Apple's sign-in sheet again at delete time fails, so we store a token at sign-in instead.
8. **Deleting the Apple link:** the account is only deleted after Apple confirms the revoke, so a failure leaves everything intact and retryable.
9. **Don't edit files with `sed -i` the Linux way on a Mac** (use `sed -i ''`).
10. **Terminal brackets:** `<value>` in instructions are placeholders. In zsh the `<` means "read a file". Leave them out.
11. **Dev vs production:** a feature that works in a dev build can still fail in TestFlight (keys, entitlements, store state). Always test the money flow on TestFlight.
12. **DNS and certificates are slow.** Wait before assuming it's broken.
13. **Keep the privacy policy and App Privacy form true to the code.** Mismatches are what get apps rejected.
14. **Money setup comes first.** Paid Apps Agreement, bank, tax and the EU trader declaration take a day or more and gate every purchase test. Start them before you need them.
15. **"Could not check" in RevenueCat and "Purchases aren't available" in the app** both mean Apple isn't serving the products yet. Check the agreement status and the subscription statuses before touching code.
16. **EAS asks "set up Push Notifications?" Answer No.** That is for remote push from a server. Oakwise uses local notifications only, which need no certificate or key. The Push capability on the App ID can stay ticked.
17. **The App Store icon must be 1024×1024 with no transparency (no alpha channel).** Apple rejects icons with an alpha channel. A new icon needs a new native build.
18. **ITMS-90725 "SDK version issue" email** is a warning, not an error. From April 2027 uploads need the iOS 27 SDK (Xcode 27). In practice: upgrade the Expo SDK when it supports it, then rebuild.
19. **Sign-up with an email that already has an account** gets a fake success and no code, on purpose (nobody can check whether someone uses a health app). The code screen therefore shows a "No code? Try logging in" hint. Decision made: keep it private (option A).
20. **Never point test tools at real accounts.** The seed script deletes the user with the exact email you give it. Use throwaway `@example.com` addresses.

---

## 12. Before each release: a checklist

- [ ] Version/build in `app.json` and `eas.json` (auto-increment handles the build number)
- [ ] `eas.json` production env is correct (Supabase URL, anon key, `appl_…` key, Sentry)
- [ ] Any new migration (`supabase_*.sql`) run, and changed edge functions redeployed
- [ ] `npx tsc --noEmit`, `npm run lint` (the one old `backfill.tsx` error is known), `npm test`
- [ ] Test on TestFlight: sign up with a code, Sign in with Apple, delete account, reset password, Premium purchase with a sandbox account, restore, cancel
- [ ] Privacy policy page loads and is current; App Privacy form answered
- [ ] App Store Connect: subscriptions "Ready to Submit" with review screenshots, App Review Notes written (demo account with a **password**, because reviewers can't read emailed codes; say how to reach Premium)
- [ ] Run your audit agents (security, auth, performance, App Store review)

**Still to do before the first public release:** the Paid Apps Agreement (bank, tax) set to Active, the EU trader declaration, subscription review screenshots, the subscriptions added to the app version, App Privacy form, age rating, two demo accounts for Apple's reviewers, store listing, the trademark check for "Oakwise", and deciding the developer account type. The full list with priorities is in `pre-submission-checklist.md`.

---

## 13. Glossary

- **Bundle ID:** the app's unique name on Apple's systems.
- **Capability:** a permission switch on the App ID (HealthKit, Push, Sign in with Apple).
- **DKIM / SPF / DMARC:** email trust records in DNS that prove a message really came from you.
- **Edge function:** a small server program on Supabase.
- **Entitlement:** the thing a payment unlocks ("Premium").
- **JWT:** a signed ticket the app sends to prove who it is. `--no-verify-jwt` turns off that check for one function.
- **Nonce:** a one-time random value that stops replay attacks.
- **RLS (row level security):** database rules so each user only reaches their own rows.
- **Sandbox:** Apple's fake-money test mode.
- **SMTP:** the standard way to hand an email to a sender (Resend).
- **TestFlight:** Apple's way to install pre-release builds.
- **Webhook:** one service calling a URL of yours when something happens.

---

## Appendix: how Claude Code uses the chat history (and tokens)

- Every time you send a message, the **whole conversation so far** is sent again so Claude can see the context. That includes tool results (file contents, command output) and screenshots.
- A **cache** makes the repeated part much cheaper and faster, but it's still counted, and a very long chat means more to carry each turn. Very long chats can also make answers less sharp.
- When a chat gets too long, it's **compacted**: replaced by a summary. Details can be lost. This chat has already been compacted once.
- **`/clear`** starts a fresh conversation. Claude then only knows what is on disk: `CLAUDE.md`, the `docs/` folder, memory notes, and this handbook. It doesn't remember anything else from the old chat.
- **`/compact`** keeps the chat but shrinks it into a summary.
- **Good habit:** finish a task, make sure what matters is written down (docs, handbook, commit messages), commit, then `/clear`, and start the next task in a new chat with one clear sentence.
- Starting a fresh chat for each separate task is the cheapest and clearest way to work.
