const DEFAULT_SETTINGS = {
  email_enabled: 1,
  whatsapp_enabled: 0,
  briefing_time: "07:00",
  daily_summary_enabled: 1,
  timezone: "Asia/Colombo",
  recipient_email: ""
};

function json(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

function validEmail(value) {
  return typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

async function getSettings(db) {
  const row = await db.prepare("SELECT * FROM notification_settings WHERE id = 'default'").first();
  return { ...DEFAULT_SETTINGS, ...(row || {}) };
}

async function api(request, env, url) {
  if (url.pathname === "/api/health") {
    return json({ ok: true, app: "My AI Executive Assistant", version: "1.2.0", runtime: "Cloudflare Workers", database: Boolean(env.DB) });
  }


  if (!env.DB && url.pathname === "/api/settings" && request.method === "GET") {
    return json({ emailEnabled: true, whatsappEnabled: false, briefingTime: "07:00", dailySummaryEnabled: true, timezone: "Asia/Colombo", recipientEmail: "", emailConfigured: Boolean(env.RESEND_API_KEY && env.REMINDER_FROM_EMAIL), databaseConfigured: false });
  }
  if (!env.DB && url.pathname === "/api/settings" && request.method === "PUT") {
    let body;
    try { body = await request.json(); } catch { return json({ error: "Invalid JSON body" }, 400); }
    const recipient = String(body.recipientEmail || "").trim();
    if (body.emailEnabled && !validEmail(recipient)) return json({ error: "Enter a valid reminder email address." }, 400);
    return json({ ok: true, databaseSaved: false, emailConfigured: Boolean(env.RESEND_API_KEY && env.REMINDER_FROM_EMAIL) });
  }
  // Demo email can be sent without D1: the browser supplies the recipient directly.
  // If D1 is available, save the recipient there as well.
  if (url.pathname === "/api/email/demo" && request.method === "POST") {
    let body;
    try { body = await request.json(); } catch { return json({ error: "Invalid JSON body" }, 400); }
    const recipient = String(body.recipientEmail || "").trim();
    if (!validEmail(recipient)) return json({ error: "Enter a valid email address before sending." }, 400);
    if (!env.RESEND_API_KEY || !env.REMINDER_FROM_EMAIL) {
      return json({ error: "Email delivery is not configured. In Cloudflare Worker Settings → Variables and Secrets, add RESEND_API_KEY and REMINDER_FROM_EMAIL. The sender address must be verified in Resend." }, 503);
    }
    let savedToDatabase = false;
    if (env.DB) {
      try {
        await env.DB.prepare(`INSERT INTO notification_settings
          (id, email_enabled, whatsapp_enabled, briefing_time, daily_summary_enabled, timezone, recipient_email, updated_at)
          VALUES ('default', 1, 0, '07:00', 1, 'Asia/Colombo', ?, CURRENT_TIMESTAMP)
          ON CONFLICT(id) DO UPDATE SET recipient_email=excluded.recipient_email, updated_at=CURRENT_TIMESTAMP`)
          .bind(recipient).run();
        savedToDatabase = true;
      } catch (error) {
        // Do not block a one-off prototype email if D1 has not been initialized yet.
        console.error("Could not persist demo recipient to D1", error);
      }
    }
    const html = `<div style="font-family:Arial,sans-serif;max-width:640px;margin:auto;color:#17251d;line-height:1.6"><div style="padding:24px;background:#08251d;color:#fff;border-radius:12px"><div style="font-size:12px;letter-spacing:2px;color:#9ed9bd">MY AI EXECUTIVE ASSISTANT</div><h1 style="margin:12px 0 4px">Good morning, Sanath</h1><p style="margin:0;color:#c8e1d5">Your executive briefing · Demonstration email</p></div><h2 style="margin-top:24px">Your day at a glance</h2><p>This is a sample email sent from the My AI Executive Assistant prototype to demonstrate its notification capability.</p><ul><li><strong>Daily priorities:</strong> Review project actions and upcoming deliverables.</li><li><strong>Customer engagement:</strong> Check scheduled site visits and follow-ups.</li><li><strong>Meetings:</strong> Review today's meeting schedule and prepare action points.</li><li><strong>Team coordination:</strong> Follow up on assignments and delivery progress.</li></ul><div style="padding:16px;background:#f1f5f3;border-radius:10px"><strong>Notification settings</strong><br>Email reminders: Enabled<br>Daily briefing: 7:00 AM (Asia/Colombo)<br>WhatsApp: Disabled</div><p style="margin-top:24px;color:#64748b;font-size:12px">Sent by My AI Executive Assistant · Presented by Sanath Kulathilaka<br>This is demonstration content; no live calendar or inbox data is included.</p></div>`;
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.REMINDER_FROM_EMAIL, to: [recipient], subject: "Demo · My AI Executive Assistant daily briefing", html })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const detail = result.message || result.name || `Resend returned HTTP ${response.status}`;
      return json({ error: `Resend could not accept the email: ${detail}` }, 502);
    }
    return json({ ok: true, accepted: true, messageId: result.id || null, recipient, savedToDatabase });
  }

  if (!env.DB) return json({ error: "Database is not configured. Add the D1 binding named DB and apply migrations." }, 503);

  if (url.pathname === "/api/settings" && request.method === "GET") {
    const settings = await getSettings(env.DB);
    return json({
      emailEnabled: Boolean(settings.email_enabled),
      whatsappEnabled: Boolean(settings.whatsapp_enabled),
      briefingTime: settings.briefing_time,
      dailySummaryEnabled: Boolean(settings.daily_summary_enabled),
      timezone: settings.timezone,
      recipientEmail: settings.recipient_email || "",
      emailConfigured: Boolean(env.RESEND_API_KEY && env.REMINDER_FROM_EMAIL),
      databaseConfigured: true
    });
  }

  if (url.pathname === "/api/settings" && request.method === "PUT") {
    let body;
    try { body = await request.json(); } catch { return json({ error: "Invalid JSON body" }, 400); }
    const recipient = String(body.recipientEmail || "").trim();
    if (body.emailEnabled && !validEmail(recipient)) return json({ error: "Enter a valid reminder email address." }, 400);
    const values = {
      email_enabled: body.emailEnabled ? 1 : 0,
      whatsapp_enabled: 0,
      briefing_time: "07:00",
      daily_summary_enabled: body.dailySummaryEnabled ? 1 : 0,
      timezone: "Asia/Colombo",
      recipient_email: recipient
    };
    await env.DB.prepare(`INSERT INTO notification_settings
      (id, email_enabled, whatsapp_enabled, briefing_time, daily_summary_enabled, timezone, recipient_email, updated_at)
      VALUES ('default', ?, 0, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(id) DO UPDATE SET email_enabled=excluded.email_enabled, whatsapp_enabled=0,
      briefing_time=excluded.briefing_time, daily_summary_enabled=excluded.daily_summary_enabled,
      timezone=excluded.timezone, recipient_email=excluded.recipient_email, updated_at=CURRENT_TIMESTAMP`)
      .bind(values.email_enabled, values.briefing_time, values.daily_summary_enabled, values.timezone, values.recipient_email).run();
    return json({ ok: true, databaseSaved: true, emailConfigured: Boolean(env.RESEND_API_KEY && env.REMINDER_FROM_EMAIL) });
  }

  if (url.pathname === "/api/tasks/sync" && request.method === "POST") {
    let body;
    try { body = await request.json(); } catch { return json({ error: "Invalid JSON body" }, 400); }
    if (!Array.isArray(body.tasks)) return json({ error: "tasks must be an array" }, 400);
    const tasks = body.tasks.slice(0, 500).map((task) => ({
      id: String(task.id), title: String(task.title || "Untitled task").slice(0, 300),
      project: String(task.project || "General").slice(0, 200),
      priority: String(task.priority || "Medium").slice(0, 20),
      done: task.done ? 1 : 0, tag: String(task.tag || "Work").slice(0, 50)
    }));
    const statements = [env.DB.prepare("DELETE FROM tasks")];
    for (const task of tasks) {
      statements.push(env.DB.prepare(`INSERT INTO tasks (id, title, project, priority, done, tag, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`)
        .bind(task.id, task.title, task.project, task.priority, task.done, task.tag));
    }
    await env.DB.batch(statements);
    return json({ ok: true, synced: tasks.length });
  }

  if (url.pathname === "/api/reminders/status" && request.method === "GET") {
    const settings = await getSettings(env.DB);
    const last = await env.DB.prepare("SELECT sent_at FROM notification_log WHERE kind='daily-summary' ORDER BY sent_at DESC LIMIT 1").first();
    return json({ emailEnabled: Boolean(settings.email_enabled), recipientConfigured: validEmail(settings.recipient_email), providerConfigured: Boolean(env.RESEND_API_KEY && env.REMINDER_FROM_EMAIL), lastSentAt: last?.sent_at || null });
  }

  return json({ error: "API endpoint not found" }, 404);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>\"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

async function sendDailySummary(env) {
  if (!env.DB) return;
  const settings = await getSettings(env.DB);
  if (!settings.email_enabled || !settings.daily_summary_enabled || !validEmail(settings.recipient_email)) return;
  if (!env.RESEND_API_KEY || !env.REMINDER_FROM_EMAIL) return;

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: settings.timezone || "Asia/Colombo", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(new Date());
  const local = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  if (local.hour !== "07" || Number(local.minute) > 4) return;

  const dayKey = `${local.year}-${local.month}-${local.day}`;
  const reminderKey = `daily-summary:${dayKey}`;
  const alreadySent = await env.DB.prepare("SELECT id FROM notification_log WHERE reminder_key = ?").bind(reminderKey).first();
  if (alreadySent) return;

  const { results = [] } = await env.DB.prepare("SELECT title, project, priority FROM tasks WHERE done = 0 ORDER BY CASE priority WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END, title").all();
  const rows = results.length
    ? results.map((task) => `<li style="margin:0 0 10px"><strong>${escapeHtml(task.title)}</strong><br><span style="color:#64748b">${escapeHtml(task.project)} · ${escapeHtml(task.priority)} priority</span></li>`).join("")
    : "<li>No pending tasks. You are all caught up!</li>";
  const html = `<div style="font-family:Arial,sans-serif;max-width:640px;margin:auto;color:#17251d"><h2>Good morning — your daily brief</h2><p>Here is your pending-task summary for ${dayKey} (Sri Lanka time).</p><p><strong>${results.length}</strong> pending task(s)</p><ul style="padding-left:20px">${rows}</ul><p style="color:#64748b;font-size:12px">My AI Executive Assistant</p></div>`;

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.REMINDER_FROM_EMAIL, to: [settings.recipient_email], subject: `Your daily executive brief · ${dayKey}`, html })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Resend email failed (${response.status}): ${JSON.stringify(result)}`);
  await env.DB.prepare("INSERT INTO notification_log (reminder_key, kind, recipient, provider_message_id, sent_at) VALUES (?, 'daily-summary', ?, ?, CURRENT_TIMESTAMP)")
    .bind(reminderKey, settings.recipient_email, result.id || null).run();
  console.log("Daily summary email sent", { dayKey, recipient: settings.recipient_email, messageId: result.id });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      try { return await api(request, env, url); }
      catch (error) { console.error("API error", error); return json({ error: "Server error", detail: error.message }, 500); }
    }
    return env.ASSETS.fetch(request);
  },
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(sendDailySummary(env).catch((error) => console.error("Scheduled reminder failed", error)));
  }
};
