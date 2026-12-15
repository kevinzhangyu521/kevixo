# Kevixo administrator signup email (disabled by default)

## What qualifies

The server reads Supabase Auth, not a browser event, callback, analytics event or sign-in.
An account created after the database activation timestamp needs an address and
`auth.users.email_confirmed_at`. Supabase sets this both when a user confirms
and when the project legitimately auto-confirms an email signup. The message
says **Auth confirmed**, not **user clicked a verification link**. Anonymous,
deleted, unconfirmed and known test accounts (`profiles.is_test_account`) are
excluded. An existing account signing in or reopening a confirmation link cannot
create another queue entry. No cumulative count is displayed: the migration does
not define a historical “real user” metric. This is not a marketing list.

The route does not participate in registration, verification, login or password
reset. The admin destination is separately configured on the server, not read
from a browser, profile or role claim. Project administrator permissions do not
grant access to the cron endpoint, which requires a separate random bearer
secret. Only the Supabase service role can execute the two queue RPCs through
its data API. No email is returned in the worker response or logged by the
worker. The configured email processor necessarily receives the address as text
inside the administrator notification. Do not enable until this use is approved
for the project and the admin mailbox is correct.

## Verify before enabling

1. Use a disposable Supabase project/local database and the migration branch.
   Run the focused TypeScript and SQL tests. Review SQL privileges and check that
   no other database migrations are being applied incidentally.
2. Configure an approved sender on the existing domain and use a dedicated,
   sending-only Resend API key. Use an authorized test administrator mailbox and
   synthetic signup accounts; never use real customer emails for acceptance
   tests. Keep the project Auth SMTP/confirmation templates unchanged.
3. The preview deployment requires these server-only settings:
   `SIGNUP_NOTICE_ENABLED` (default `false`), `SIGNUP_NOTICE_ADMIN_EMAIL`,
   `SIGNUP_NOTICE_FROM_EMAIL`, `SIGNUP_NOTICE_RESEND_API_KEY` and
   `SIGNUP_NOTICE_CRON_SECRET` (at least 32 characters; generate a random
   secret). The worker reuses `NEXT_PUBLIC_SUPABASE_URL` and
   `SUPABASE_SERVICE_ROLE_KEY` for **that same environment**. Do not point
   preview at the production Supabase URL, service key or production mail
   credentials. Do not put secrets in scripts, logs or public variables.
4. In the test database, set the cutoff *before* creating synthetic accounts:
   `UPDATE public.kevixo_signup_notice_settings SET enabled_from = now() WHERE singleton;`
   Enable the test worker. Invoke `POST /api/internal/signup-notices` with its
   bearer secret from an authorized scheduler. Confirm a synthetic email is
   not queued before verification; confirm the account, invoke the worker
   again, and verify initial receipt in the approved inbox. Reinvoke twice and
   verify no second email. For auto-confirm, use a disposable project or
   fixture; do not turn off production verification. Then disable test mode.
5. Only after authorization: apply **only**
   `20261215221000_kevixo_signup_notices.sql` to production; leave both flags
   off. Set the five production variables, verify sender/domain and mailbox,
   configure the authorized scheduler and check that the database cutoff is
   still null. After a healthy deployment, set the database cutoff to now
   exactly once, and turn on the server flag. Never rewrite the cutoff or reset
   the queue to try to resend. Roll back by disabling the server flag and
   pausing the job. Preserve dedupe records and the cutoff during a pause.

## Scheduler and operation

Use an existing zero-cost scheduler that can do authenticated HTTPS **POST**.
Suggested cadence: every 15 minutes. Supabase Cron can call the endpoint via
`pg_net`; store the bearer in Supabase Vault, not the Cron command or source.
After separately authorizing the scheduler, enable the Cron/pg_net/Vault
integrations in the **intended** project if needed, create a Vault secret
named `kevixo_signup_notice_cron_token` with the same random bearer as the
worker, and configure a SQL job such as:

```sql
-- Example only: run in the intended project after approval. This is not a migration.
select cron.schedule('kevixo-signup-notices', '*/15 * * * *', $$
  select net.http_post(
    url := 'https://www.kevixo.com/api/internal/signup-notices',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (
      select decrypted_secret from vault.decrypted_secrets
      where name = 'kevixo_signup_notice_cron_token'
    )),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
$$);
```

For preview use its authorized URL and isolated Vault secret. Do not disable
deployment protection to make a test work. Check the first run's HTTP result
and queue states; a Cron SQL success alone does not mean an email was delivered.
If the existing plan cannot provide this cadence with no extra costs, leave
disabled rather than buying a plan.

Queue attempts are leased atomically, have bounded timeouts and retry
temporarily unavailable or rate-limited provider responses. Every attempt uses
the same provider idempotency key and immutable payload. Five attempts maximum;
the worker also stops before 20 hours from first claim, inside Resend's 24-hour
idempotency window. If the sender, recipient, payload version or sending key
changes after an attempt, the row is terminally quarantined instead of replayed.
A response accepted by the provider is not proof of inbox delivery. A permanently
failed or ambiguous row must be investigated with the provider before any manual
action; there is deliberately no reset/resend endpoint. Terminal rows clear
the email snapshot and retain the reason code for admin SQL inspection:

```sql
select state, last_error, count(*)
from public.kevixo_signup_notice_queue group by state,last_error;
```

Resend currently advertises up to 100 transactional emails/day and 3,000/month
on Free; shared usage counts against the allowance. Verify the account remains
on Free and use an approved verified sender (existing DNS only). No mail
account, DNS changes, credentials or paid services are provisioned by this PR.
References: [Resend limits](https://resend.com/pricing),
[Resend idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys),
[Supabase Auth settings](https://supabase.com/docs/guides/auth/general-configuration),
[Supabase Cron and Vault](https://supabase.com/docs/guides/functions/schedule-functions).
