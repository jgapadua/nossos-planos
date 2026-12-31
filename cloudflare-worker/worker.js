// Cloudflare Worker (Plano Grátis) com merge automático por item para João & Anna no iPhone.
// 1. Crie um KV Namespace chamado `PARATY_KV` e vincule ao Worker (Binding name: PARATY_KV).
// 2. Adicione a variável/secret `COUPLE_PIN` com o código secreto escolhido por vocês.

export default {
  async fetch(request, env) {
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, PUT, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, X-Couple-Pin",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);
    const pin = request.headers.get("X-Couple-Pin") || url.searchParams.get("pin") || "";
    const expectedPin = env.COUPLE_PIN;

    if (!expectedPin) {
      return new Response(JSON.stringify({ error: "COUPLE_PIN nao configurado no Worker" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (pin !== expectedPin) {
      return new Response(JSON.stringify({ error: "PIN invalido" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const key = url.searchParams.get("room") || "paraty-jan-2027";

    if (request.method === "GET") {
      const raw = await env.PARATY_KV.get(key);
      return new Response(raw || JSON.stringify({ updatedAt: null, expenses: [] }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    }

    if (request.method === "PUT" || request.method === "POST") {
      const bodyText = await request.text();
      if (bodyText.length > 131072) {
        return new Response(JSON.stringify({ error: "Payload muito grande" }), {
          status: 413,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const incoming = JSON.parse(bodyText);
      const rawExisting = await env.PARATY_KV.get(key);
      const existing = rawExisting ? JSON.parse(rawExisting) : null;

      let merged;
      if (incoming.reset || !existing || !Array.isArray(existing.expenses)) {
        merged = {
          balances: incoming.balances,
          expenses: incoming.expenses || [],
          updatedAt: new Date().toISOString(),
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
          updatedAt: new Date().toISOString(),
        };
      }

      await env.PARATY_KV.put(key, JSON.stringify(merged));
      return new Response(JSON.stringify(merged), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    }

    return new Response("Method Not Allowed", { status: 405, headers: corsHeaders });
  },
};
