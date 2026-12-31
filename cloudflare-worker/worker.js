// Cloudflare Worker (Plano Grátis) para sincronização em tempo real entre iPhone do João, iPhone da Anna e Antigravity.
// Crie 1 Worker no painel Cloudflare, vincule um KV Namespace chamado `PARATY_KV` e defina a variável de ambiente `COUPLE_PIN`.

export default {
  async fetch(request, env) {
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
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
      return new Response(raw || JSON.stringify({ updatedAt: null, items: {} }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    }

    if (request.method === "PUT") {
      const body = await request.text();
      if (body.length > 65536) {
        return new Response(JSON.stringify({ error: "Payload muito grande" }), {
          status: 413,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      await env.PARATY_KV.put(key, body);
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response("Method Not Allowed", { status: 405, headers: corsHeaders });
  },
};
