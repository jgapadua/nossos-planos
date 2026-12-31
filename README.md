# Paraty 2027 — Roteiro & Controle de Gastos do Casal

Web App mobile-first otimizado para **iPhone (Safari)** com proteção por código do casal (`AES-256-GCM`), roteiro fechado (`03–08/01/2027`), controle de caixas e sincronização em tempo real opcional via **Cloudflare Workers + KV (plano grátis)**.

## Passo a Passo — Tempo Real Grátis na Cloudflare
1. Crie/entre em **https://dash.cloudflare.com** (plano Free).
2. No menu lateral: **Storage & Databases → Workers KV → Create** (nome: `PARATY_KV`).
3. No menu lateral: **Compute (Workers) → Workers & Pages → Create → Create Worker** (nome ex.: `paraty-sync`) → **Deploy** → **Edit code**.
4. Apague o código de exemplo e cole o conteúdo de `cloudflare-worker/worker.js` → clique em **Deploy**.
5. No Worker criado: **Settings → Bindings → Add → KV Namespace** → Variable name: `PARATY_KV` → escolha o namespace criado.
6. Ainda em **Settings → Variables and Secrets → Add** → Type: `Secret`, Variable name: `COUPLE_PIN`, Value: uma senha escolhida por vocês → **Deploy**.
7. No app (`https://jgapadua.github.io/paraty-passeios/`), toque em **Tempo Real** no topo e cole a URL do Worker (`https://paraty-sync.<seu-usuario>.workers.dev`) e o `COUPLE_PIN` nos 2 iPhones.
