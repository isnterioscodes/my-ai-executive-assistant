# My AI Executive Assistant — Cloudflare Workers

React + Vite application deployed as a Cloudflare Worker with Static Assets, D1 persistence for notification preferences/tasks, and a scheduled email briefing.

## Notification preferences implemented

- Email reminders: enabled by default.
- WhatsApp reminders: disabled.
- Daily briefing: 07:00, `Asia/Colombo` (Sri Lanka time).
- Daily pending-task summary: enabled.
- The Worker checks every five minutes and uses a D1 log key to prevent duplicate daily emails.
- The browser syncs the current task list to D1 whenever tasks are changed and on initial app load.

## One-time Cloudflare setup (browser only)

### 1. Create the D1 database

1. Open Cloudflare Dashboard → **Workers & Pages** → **D1 SQL Database** (or **Storage & databases → D1**).
2. Create a database named `my-ai-executive-assistant-db`.
3. Copy its Database ID.
4. In the GitHub repository, edit `wrangler.jsonc` and replace `REPLACE_WITH_YOUR_D1_DATABASE_ID` with the copied ID. Keep the binding name `DB` and database name unchanged.

### 2. Create the tables

1. Open the new D1 database → **Console** / **SQL Console**.
2. Copy all SQL from `migrations/0001_init.sql` in this repository.
3. Paste and execute it in the D1 console.

This creates `notification_settings`, `tasks`, and `notification_log`, and inserts the requested default preferences.

### 3. Configure Resend email delivery

1. Create/sign in to a Resend account at https://resend.com/.
2. Create an API key.
3. Verify a sender domain in Resend and choose a sender such as `Executive Assistant <reminders@yourdomain.com>`.
4. In Cloudflare → Workers & Pages → `my-ai-executive-assistant` → **Settings → Variables and Secrets**, add:
   - `RESEND_API_KEY` as a **Secret**.
   - `REMINDER_FROM_EMAIL` as a text variable containing the verified sender address.
5. Save and redeploy the Worker.

Do not put the Resend API key in GitHub or in frontend code. A verified sender domain is required for reliable production delivery; Resend's test sender has restrictions.

### 4. Deploy

Cloudflare Worker build settings:

- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`
- Root directory: `/`
- Production branch: `main`

The `wrangler.jsonc` file configures the D1 binding and the `*/5 * * * *` Cron Trigger. Cloudflare Cron Triggers execute in UTC; the Worker converts the current time to `Asia/Colombo` and sends the digest at 07:00 local time.

## App settings

Open the app → **Settings** → enter the destination email address → **Save preferences**. The settings page shows whether the Resend provider secrets are configured.

## API endpoints

- `GET /api/health` — Worker health and D1 binding status.
- `GET /api/settings` — notification preferences and provider readiness.
- `PUT /api/settings` — save notification preferences and recipient email.
- `POST /api/tasks/sync` — sync current tasks to D1 for the daily summary.
- `GET /api/reminders/status` — email configuration and last successful daily send.
- `POST /api/email/demo` — sends a fixed demonstration briefing to the saved reminder email address.

## Important security and rollout notes

- The current UI is a single-user prototype and does not yet implement application login. Before entering real customer, project, or personal information, make the GitHub repository private and protect the deployed Worker with Cloudflare Access (or add proper authentication).
- D1 and Resend setup are required before emails can be delivered. Until then, the app runs as a dashboard and the Settings page will indicate that provider setup is pending.
- WhatsApp is intentionally disabled. No WhatsApp messages are sent.
- Task data is mirrored from the browser to D1. Other module records remain browser-local in this prototype.

## Local development (optional)

Requires Node.js and npm:

```bash
npm install
npm run dev
```


## Manual demonstration email

The Settings screen includes a **Send demo email** button. Enter a recipient email address and configure these Worker secrets:

- `RESEND_API_KEY` — Resend API key
- `REMINDER_FROM_EMAIL` — sender address verified in Resend

The button calls `POST /api/email/demo` and sends a fixed sample executive briefing immediately to the saved reminder email address. D1 must be configured and the address must be saved first. The Resend secrets are also required. The daily scheduled summary continues to use the saved D1 notification preferences.

The demonstration presenter identity is Sanath Kulathilaka. WhatsApp notifications remain disabled.


## Prototype email troubleshooting (demo button)

The Settings page stores the recipient address in this browser immediately. Pressing **Send demo email** submits the entered address directly to the Worker; pressing **Save preferences** first is no longer required. If D1 is connected, the Worker also persists the recipient there.

For actual email delivery, configure these Worker secrets in Cloudflare → Workers & Pages → your Worker → Settings → Variables and Secrets:

- `RESEND_API_KEY`: a Resend API key with permission to send emails. Add it as a secret, not as a plain-text variable.
- `REMINDER_FROM_EMAIL`: a sender address on a domain verified in Resend, for example `Executive Assistant <assistant@your-verified-domain.com>`.

A successful button response means Resend accepted the message and returned a message ID. It does not guarantee inbox placement. Check Resend email logs and the recipient's spam folder if the message is not visible. The Worker now returns the specific Resend rejection reason to the Settings screen.

If the recipient address is only stored in browser storage, it is available on that same browser/device. Connect and initialize Cloudflare D1 to persist it across devices and enable scheduled daily summaries.
