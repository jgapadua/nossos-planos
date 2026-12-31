# Paraty 2027 — Roteiro & Controle de Gastos do Casal

Web App mobile-first otimizado para **iPhone (Safari)** com proteção por código do casal (`AES-256-GCM`), roteiro fechado (`03–08/01/2027`), controle de caixas, sincronização em tempo real via **Cloudflare Workers + KV** e banco SQL **Cloudflare D1 (`paraty-db`)** com auditoria completa de acessos, navegação e alterações.

## Passo a Passo — Tempo Real + Banco SQL D1 Grátis na Cloudflare
1. Crie/entre em **https://dash.cloudflare.com** (plano Free).
2. No menu lateral: **Storage & Databases → Workers KV → Create** (nome: `PARATY_KV`) e **D1 SQL Database → Create** (nome: `paraty-db`).
3. No menu lateral: **Compute (Workers) → Workers & Pages → Create → Start with Hello World** (nome: `paraty-sync`) → **Deploy** → **Edit code**.
4. Apague o código de exemplo e cole o conteúdo de `cloudflare-worker/worker.js` → clique em **Deploy**.
5. No Worker criado: **Settings → Bindings → Add**:
   - **KV Namespace**: Variable name `PARATY_KV` → escolha `PARATY_KV`
   - **D1 Database**: Variable name `PARATY_DB` → escolha `paraty-db`
6. Em **Settings → Variables and Secrets → Add** → Type: `Secret`, Variable name: `COUPLE_PIN`, Value: uma senha escolhida por vocês → **Deploy**.
7. No app (`https://jgapadua.github.io/paraty-passeios/`), desbloqueie com a senha do casal e veja a aba **🛰️ Acessos & Logs**.
