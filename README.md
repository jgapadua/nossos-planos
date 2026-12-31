# Nossos Planos — Hub Privado E2EE

Web App mobile-first para planejamento conjunto com proteção criptográfica no cliente (`AES-256-GCM` + `PBKDF2 310.000` iterações), login individual por senha (`AUTH_SLOTS` + `DEK` compartilhada), múltiplos planos dinâmicos (`+ Novo Plano`) com roteiro editável, gastos por plano, checklists e auditoria completa via **Cloudflare Workers + KV (`NOSSOS_PLANOS_KV`) + D1 (`nossos-planos-db`)**.

## Arquitetura Cloudflare (`nossos-planos`)
1. **Workers KV:** Namespace `NOSSOS_PLANOS_KV` (binding `PLANOS_KV`).
2. **D1 SQL Database:** `nossos-planos-db` (binding `PLANOS_DB`), com tabelas `encrypted_items`, `device_sessions` e `activity_logs`.
3. **Worker:** `nossos-planos` (`https://nossos-planos.joaogabrielpadua.workers.dev`), código em `cloudflare-worker/worker.js` e Secret `COUPLE_PIN`.
4. **Zero texto claro na nuvem e no GitHub:** planos, roteiros, valores, contas e detalhes dos eventos trafegam e são armazenados apenas cifrados (`AES-256-GCM`).
