// Cloudflare Worker (Plano Grátis) com KV + Banco SQL D1 (paraty-db)
// Sincronização em tempo real + rastreamento de sessões (IP/Cidade/Dispositivo) + auditoria completa.
// Bindings esperados:
//   - KV Namespace: PARATY_KV
//   - D1 Database:  PARATY_DB
//   - Secret:       COUPLE_PIN

function getCorsHeaders(request) {
  const origin = request.headers.get("Origin") || "";
  const allowed =
    origin === "https://jgapadua.github.io" ||
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
  return {
    "Access-Control-Allow-Origin": allowed ? origin : "https://jgapadua.github.io",
    "Vary": "Origin",
    "Access-Control-Allow-Methods": "GET, PUT, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Couple-Pin, X-Actor, X-Device-Id, X-Device-Platform, X-Current-Tab",
  };
}

function parseDeviceLabel(ua, platform) {
  let os = "Desconhecido";
  if (/iPhone/i.test(ua)) os = "📱 iPhone";
  else if (/iPad/i.test(ua)) os = "📱 iPad";
  else if (/Android/i.test(ua)) os = "📱 Android";
  else if (/Windows/i.test(ua)) os = "💻 Windows";
  else if (/Macintosh|Mac OS X/i.test(ua)) os = "💻 Mac";
  else if (/Linux/i.test(ua)) os = "💻 Linux";
  else if (/PowerShell|curl/i.test(ua)) os = "🛠️ Script/API";

  let browser = "";
  if (platform === "pwa") browser = "App Tela Início";
  else if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/CriOS|Chrome\//i.test(ua)) browser = "Chrome";
  else if (/FxiOS|Firefox\//i.test(ua)) browser = "Firefox";
  else if (/Safari\//i.test(ua) && !/Chrome|CriOS/i.test(ua)) browser = "Safari";

  return browser ? (os + " (" + browser + ")") : os;
}

function extractClient(request, url, meta = {}) {
  const cf = request.cf || {};
  const ip = String(request.headers.get("CF-Connecting-IP") || "");
  const ua = String(request.headers.get("User-Agent") || "");
  const actor = String(meta.actor || request.headers.get("X-Actor") || url.searchParams.get("actor") || "desconhecido").slice(0, 40);
  const deviceId = String(meta.deviceId || request.headers.get("X-Device-Id") || url.searchParams.get("deviceId") || "").slice(0, 80);
  const platform = String(meta.platform || request.headers.get("X-Device-Platform") || url.searchParams.get("platform") || "").slice(0, 40);
  const tab = String(meta.tab || request.headers.get("X-Current-Tab") || url.searchParams.get("tab") || "").slice(0, 40);
  return {
    actor,
    deviceId: deviceId || ("anon-" + (ip || "unknown")),
    platform,
    tab,
    ip,
    city: String(cf.city || ""),
    region: String(cf.regionCode || cf.region || ""),
    country: String(cf.country || ""),
    isp: String(cf.asOrganization || ""),
    colo: String(cf.colo || ""),
    ua: ua.slice(0, 240),
    deviceLabel: parseDeviceLabel(ua, platform),
  };
}

async function upsertSession(db, client, nowIso, countHit = true) {
  if (!db) return;
  try {
    await db.prepare([
      "INSERT INTO device_sessions (",
      "  device_id, actor, device_label, platform, ip, city, region, country, isp, colo,",
      "  last_tab, first_seen_at, last_seen_at, hits, user_agent",
      ") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)",
      "ON CONFLICT(device_id) DO UPDATE SET",
      "  actor = CASE WHEN excluded.actor != 'desconhecido' AND excluded.actor != '' THEN excluded.actor ELSE device_sessions.actor END,",
      "  device_label = excluded.device_label,",
      "  platform = CASE WHEN excluded.platform != '' THEN excluded.platform ELSE device_sessions.platform END,",
      "  ip = excluded.ip, city = excluded.city, region = excluded.region, country = excluded.country,",
      "  isp = excluded.isp, colo = excluded.colo,",
      "  last_tab = CASE WHEN excluded.last_tab != '' THEN excluded.last_tab ELSE device_sessions.last_tab END,",
      "  last_seen_at = excluded.last_seen_at, hits = device_sessions.hits + ?, user_agent = excluded.user_agent"
    ].join(" ")).bind(
      client.deviceId, client.actor, client.deviceLabel, client.platform,
      client.ip, client.city, client.region, client.country, client.isp, client.colo,
      client.tab, nowIso, nowIso, client.ua, countHit ? 1 : 0
    ).run();
  } catch (e) {}
}

async function insertLog(db, client, nowIso, ev) {
  if (!db) return;
  try {
    await db.prepare([
      "INSERT INTO activity_logs (",
      "  created_at, actor, device_id, device_label, ip, city, region, country, isp,",
      "  event_type, tab, item_id, summary, details",
      ") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ].join(" ")).bind(
      nowIso,
      String(ev.actor || client.actor || "desconhecido").slice(0, 40),
      client.deviceId,
      client.deviceLabel,
      client.ip,
      client.city,
      client.region,
      client.country,
      client.isp,
      String(ev.eventType || "EVENT").slice(0, 40),
      String(ev.tab || client.tab || "").slice(0, 40),
      String(ev.itemId || "").slice(0, 80),
      String(ev.summary || "").slice(0, 300),
      String(ev.details || "").slice(0, 1500)
    ).run();
  } catch (e) {}
}

async function syncExpensesToD1(db, expenses, actor) {
  if (!db || !Array.isArray(expenses) || expenses.length === 0) return;
  try {
    const stmt = db.prepare([
      "INSERT INTO expenses (",
      "  id, date, title, cat, payer, method, amount, status, pre_paid, unplanned, note, deleted, updated_at, updated_by",
      ") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      "ON CONFLICT(id) DO UPDATE SET",
      "  date = excluded.date, title = excluded.title, cat = excluded.cat, payer = excluded.payer,",
      "  method = excluded.method, amount = excluded.amount, status = excluded.status, pre_paid = excluded.pre_paid,",
      "  unplanned = excluded.unplanned, note = excluded.note, deleted = excluded.deleted, updated_at = excluded.updated_at,",
      "  updated_by = CASE WHEN excluded.updated_at >= expenses.updated_at THEN excluded.updated_by ELSE expenses.updated_by END",
      "WHERE excluded.updated_at >= expenses.updated_at"
    ].join(" "));
    const batch = [];
    for (const ex of expenses) {
      if (!ex || !ex.id) continue;
      batch.push(stmt.bind(
        String(ex.id),
        String(ex.date || ""),
        String(ex.title || ""),
        String(ex.cat || ""),
        String(ex.payer || "joao"),
        String(ex.method || "cc"),
        Number(ex.amount || 0),
        String(ex.status || "planned"),
        ex.prePaid ? 1 : 0,
        ex.unplanned ? 1 : 0,
        String(ex.note || ""),
        ex.deleted ? 1 : 0,
        Number(ex.updatedAt || Date.now()),
        String(actor || "")
      ));
    }
    if (batch.length > 0) await db.batch(batch);
  } catch (e) {}
}

export default {
  async fetch(request, env) {
    const cors = getCorsHeaders(request);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);
    if (url.pathname === "/favicon.ico") {
      return new Response(null, { status: 204, headers: cors });
    }

    const expectedPin = env.COUPLE_PIN;
    if (!expectedPin) {
      return new Response(JSON.stringify({ error: "COUPLE_PIN nao configurado no Worker" }), {
        status: 500,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const nowIso = new Date().toISOString();
    const baseClient = extractClient(request, url);
    const rlKey = "rl:" + (baseClient.ip || "unknown");

    const pin = request.headers.get("X-Couple-Pin") || url.searchParams.get("pin") || "";
    if (pin !== expectedPin) {
      let tries = 0;
      try {
        tries = Number((await env.PARATY_KV.get(rlKey)) || "0") + 1;
        await env.PARATY_KV.put(rlKey, String(tries), { expirationTtl: 300 });
      } catch (e) {}

      await insertLog(env.PARATY_DB, { ...baseClient, actor: "desconhecido" }, nowIso, {
        eventType: tries >= 15 ? "RATE_LIMIT" : "AUTH_FAIL",
        summary: "Acesso bloqueado (tentativa #" + tries + " com PIN inválido/ausente)",
        details: JSON.stringify({ path: url.pathname + url.search, ua: baseClient.ua.slice(0, 120) }),
      });

      if (tries >= 15) {
        return new Response(JSON.stringify({ error: "Muitas tentativas. Aguarde 5 minutos." }), {
          status: 429,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ error: "PIN invalido" }), {
        status: 401,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const action = url.searchParams.get("action") || "";
    const key = url.searchParams.get("room") || "paraty-jan-2027";

    // Consulta de sessões & auditoria SQL (D1)
    if (request.method === "GET" && action === "logs") {
      if (url.searchParams.get("presence") === "1") {
        await upsertSession(env.PARATY_DB, baseClient, nowIso, false);
      }
      const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") || "150", 10) || 150, 10), 300);
      let sessions = [];
      let logs = [];
      if (env.PARATY_DB) {
        const sRes = await env.PARATY_DB.prepare(
          "SELECT device_id, actor, device_label, platform, ip, city, region, country, isp, last_tab, first_seen_at, last_seen_at, hits FROM device_sessions ORDER BY last_seen_at DESC LIMIT 30"
        ).all();
        const lRes = await env.PARATY_DB.prepare(
          "SELECT id, created_at, actor, device_id, device_label, ip, city, region, country, isp, event_type, tab, item_id, summary, details FROM activity_logs ORDER BY id DESC LIMIT ?"
        ).bind(limit).all();
        sessions = sRes.results || [];
        logs = lRes.results || [];
      }
      return new Response(JSON.stringify({ sessions, logs, serverNow: nowIso }), {
        status: 200,
        headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    }

    // Leitura normal de sincronização (KV rápido; presença opcional no D1)
    if (request.method === "GET") {
      if (url.searchParams.get("presence") === "1") {
        await upsertSession(env.PARATY_DB, baseClient, nowIso, true);
      }
      const raw = await env.PARATY_KV.get(key);
      return new Response(raw || JSON.stringify({ updatedAt: null, expenses: [] }), {
        status: 200,
        headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    }

    // Registro dedicado de evento de navegação/abertura/ação no D1
    if (request.method === "POST" && action === "log") {
      const bodyText = await request.text();
      if (bodyText.length > 16384) {
        return new Response(JSON.stringify({ error: "Log muito grande" }), {
          status: 413,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
      const payload = JSON.parse(bodyText || "{}");
      const client = extractClient(request, url, payload);
      await upsertSession(env.PARATY_DB, client, nowIso, true);
      await insertLog(env.PARATY_DB, client, nowIso, payload);
      return new Response(JSON.stringify({ ok: true, serverNow: nowIso }), {
        status: 200,
        headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    }

    // Merge sem conflito (KV) + espelho SQL e trilha de auditoria (D1)
    if (request.method === "PUT" || request.method === "POST") {
      const bodyText = await request.text();
      if (bodyText.length > 163840) {
        return new Response(JSON.stringify({ error: "Payload muito grande" }), {
          status: 413,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }

      const incoming = JSON.parse(bodyText);
      const client = extractClient(request, url, incoming.client || {});
      const rawExisting = await env.PARATY_KV.get(key);
      const existing = rawExisting ? JSON.parse(rawExisting) : null;

      let merged;
      if (incoming.reset || !existing || !Array.isArray(existing.expenses)) {
        merged = {
          balances: incoming.balances,
          expenses: incoming.expenses || [],
          updatedAt: nowIso,
        };
      } else {
        const byId = new Map();
        for (const item of existing.expenses) {
          if (item && item.id) byId.set(item.id, item);
        }
        for (const item of incoming.expenses || []) {
          if (!item || !item.id) continue;
          const prev = byId.get(item.id);
          if (!prev || (item.updatedAt || 0) >= (prev.updatedAt || 0)) {
            byId.set(item.id, item);
          }
        }
        merged = {
          balances: incoming.balances || existing.balances,
          expenses: Array.from(byId.values()),
          updatedAt: nowIso,
        };
      }

      await env.PARATY_KV.put(key, JSON.stringify(merged));
      await upsertSession(env.PARATY_DB, client, nowIso, true);
      await syncExpensesToD1(env.PARATY_DB, merged.expenses, client.actor);

      if (Array.isArray(incoming.auditEvents) && incoming.auditEvents.length > 0) {
        for (const ev of incoming.auditEvents.slice(0, 10)) {
          await insertLog(env.PARATY_DB, client, nowIso, ev);
        }
      } else {
        await insertLog(env.PARATY_DB, client, nowIso, {
          eventType: incoming.reset ? "STATE_RESET" : "SYNC_PUT",
          summary: incoming.reset ? "Estado inicializado/restaurado na nuvem" : "Sincronização de lançamentos",
        });
      }

      return new Response(JSON.stringify(merged), {
        status: 200,
        headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    }

    return new Response("Method Not Allowed", { status: 405, headers: cors });
  },
};
