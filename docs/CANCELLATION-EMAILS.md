# Cancellation emails (draft, not built yet)

Written 2026-12-20. Nothing here is sent yet: the `billing` function records the end date (`subscriptions.cancel_at`,
036) but emails nobody. This is the text and the plan, so it isn't lost. Needs the lawyer's read with the Terms rewrite.

## Why these emails, and when

The customer owns what they make (Terms, "What you make is yours"), and Sogilex does not hold domains. So when
someone cancels, they get everything they need to leave while their account still exists, not after it's deleted
(after deletion we shouldn't still have their files or their email).

| # | When | Trigger |
|---|---|---|
| 1 | Right after they cancel | `cancel_at` goes from empty to a date (Stripe webhook in `billing`) |
| 2 | 7 days before the plan ends | Daily job: plans whose `cancel_at` is 6 to 7 days away, reminder not sent yet |
| 3 | The day the plan ends | Stripe's `customer.subscription.deleted` (status becomes `canceled`) in `billing` |
| 4 | 30 days, then 7 days, before files are deleted forever | Daily job: 90 days after the plan ends, sign-in restarts it (decided 12-20; see Decisions) |
| 5 | When they ask to delete the account | Not an email: a "Download your files first" step in the delete screen |
| - | Always | A "Download everything" button on Your account (doesn't exist yet) |

Rules: send from `Sogilex <hello@mail.sogilex.com>` through Resend (same key as `message-email`). Send each email once
per cancellation (store `cancel_email_sent_at`, `cancel_reminder_sent_at`, `ended_email_sent_at`; deletion warnings in their own columns). If they keep the plan before it ends
(`cancel_at` back to empty), send nothing more. Links, not attachments: a site with photos can be too big for email.
The domain section only appears if they have a row in `custom_domains`.

## Email 1: right after they cancel

**Subject:** Your Sogilex plan ends on [END DATE]

Hi [FIRST NAME, or "there"],

You've cancelled your [PLAN NAME] plan. Nothing changes until **[END DATE]**: your website and online menu stay up
until then, and you can keep making changes.

**Your work is yours.** Download it any time, now or after your plan ends:

- **Your website:** open it in Build and choose Download. You get one file with your photos built in. It works with
  any web host. [LINK: build.sogilex.com]
- **Menus, flyers and posts:** open each one and save it as a PDF or image.
- **Quotes and invoices:** [EXPORT LINK, once built] for a copy of your invoices and customer list.

**What stops on [END DATE]:**

- Your website at [SITE ADDRESS] shows "not available right now".
- Your online menu stops, so **QR codes you've printed will stop working**. [OPEN DECISION: grace period or redirect.]
- Pay and Shop buttons on your site stop working, because payments go through Sogilex.

Nothing is deleted. Choose a plan again and everything comes straight back, with nothing to redo.

[ONLY IF THEY HAVE THEIR OWN WEB ADDRESS]
**Your web address ([DOMAIN]) stays yours.** It's registered in your name with [your registrar], not with us. To move
your site somewhere else:

1. Upload the file you downloaded to your new web host. They'll give you an address to point to.
2. Sign in where you bought [DOMAIN] and open its DNS settings.
3. Find the record for [HOSTNAME] that points to `domains.sogilex.net`, and change it to the address your new host gave you.

**Not moving it anywhere?** Delete that record instead. Leaving it pointed at Sogilex after your plan ends isn't safe.
[/ONLY IF]

Changed your mind? Keep your plan in Manage billing before [END DATE]: [LINK: build.sogilex.com/account/]

Questions? Reply to this email.

Sogilex

## Email 2: 7 days before

**Subject:** Your Sogilex website goes offline on [END DATE]

Hi [FIRST NAME, or "there"],

A reminder: your [PLAN NAME] plan ends in 7 days, on **[END DATE]**. After that, your website and online menu go
offline, and printed QR codes stop working.

If you haven't yet, download your website now from Build: [LINK]. The full steps are in the email we sent on
[CANCEL DATE].

[ONLY IF OWN WEB ADDRESS] Don't forget to change or delete the record for [HOSTNAME] that points to
`domains.sogilex.net`. [/ONLY IF]

Want to keep it? Keep your plan in Manage billing: [LINK: build.sogilex.com/account/]

Sogilex

## Email 3: the day the plan ends

**Subject:** Your Sogilex website is offline now

Hi [FIRST NAME, or "there"],

Your [PLAN NAME] plan ended today. Your website at [SITE ADDRESS] and your online menu now show "not available right
now", and printed QR codes no longer open your menu.

**Nothing is deleted.** Your website, menus, flyers, posts and invoices are still in your account. Sign in any time to
download them: [LINK: build.sogilex.com]

[ONLY IF OWN WEB ADDRESS] If [HOSTNAME] still points to `domains.sogilex.net`, change it to your new host or delete
that record now. [/ONLY IF]

Want it back? Choose a plan and everything comes straight back, with nothing to redo: [LINK: build.sogilex.com/checkout/]

We keep your files for 90 days after your plan ends, until [DELETE DATE]. Signing in starts the 90 days again. We'll
email you 30 days and 7 days before anything is deleted.

Sogilex

## Email 4: before files are deleted forever (30 days, then 7 days)

Rule (decided 12-20): 90 days after the plan ends, and signing in starts the 90 days again. Don't turn it on until the
privacy policy says so (today it says we keep everything while the account exists). Send it twice: 30 days before, then 7 days before.
If they sign in or choose a plan in between, the countdown stops and nothing is deleted.

**Subject:** Your Sogilex files will be deleted on [DELETE DATE]

Hi [FIRST NAME, or "there"],

Your Sogilex plan ended on [END DATE], and your account hasn't been used since. On **[DELETE DATE]** we'll delete
your account and everything in it for good: your website, menus, flyers, posts, photos, and your quotes and invoices.
We can't bring them back after that.

**To keep a copy,** sign in and download what you want before [DELETE DATE]: [LINK: build.sogilex.com]

- Your website: Download in Build (one file, photos built in).
- Menus, flyers and posts: save each as a PDF or image.
- Quotes and invoices: [EXPORT LINK]. You may need these for your taxes.

**To keep your account,** just sign in before [DELETE DATE]. Nothing will be deleted.

Questions? Reply to this email.

Sogilex

## Decisions still open (fill in before building)

- **QR codes after cancelling:** grace period (how long?) or a redirect to where they move the menu.
- **Pricing:** if done-for-you becomes "Do it yourself + our time", email 1 should offer "drop to Do it yourself
  ($19) and keep your site live" before saying goodbye. Done-for-you clients need their own version of email 1
  (their cancellation doesn't go through Stripe self-serve).
- **Deletion rule: DECIDED 2026-12-20 (owner): 90 days.** An account whose paid plan has ended is deleted 90 days
  after the plan ends; signing in starts the 90 days again. Warnings 30 and 7 days before (email 4); choosing a plan
  stops it. Free accounts that never paid: NOT deleted (owner, 12-20); they stay as the privacy policy says today. The job picks
  accounts by a paid subscription that ended (subscriptions row 'canceled'), not by the plan they fell back to. Before turning deletion on:
  (a) privacy policy says it (draft: "If your paid plan ends and you don't sign in for 90 days, we delete your
  account and everything in it. We email you 30 days and 7 days before."), with the lawyer's read at switch-over;
  (b) the Invoices export and Download everything exist, so the warnings can point to them.
- **Invoices export** and the **Download everything** button don't exist yet.

## To build (in order)

1. Columns `cancel_email_sent_at`, `cancel_reminder_sent_at` on `subscriptions` (new migration).
2. In `billing`, after storing a new `cancel_at`: send email 1 (once).
3. Email 3 in `billing` when the subscription becomes `canceled`.
4. A daily scheduled job (pg_cron calling the function) for email 2, and later email 4 plus the deletion itself.
5. Domain section from `custom_domains`; the ownership check in `domains` (the takeover gap) before the
   own-address add-on is sold.
6. Download step in account deletion; Download everything; Invoices export.
