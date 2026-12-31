# Guia de Passeios — Paraty (03 a 08/01/2027)

Web App leve otimizado para **iPhone (Safari)** para o casal visualizar fotos reais, comparar preços, votar e montar o roteiro de passeios em Paraty.

## 1. Hospedagem Gratuita (GitHub Pages)
1. Subir esta pasta em um repositório GitHub (ex.: `paraty-passeios`).
2. Ativar **Settings → Pages → Deploy from branch (`main` / `/root`)**.
3. Abrir o link `https://<usuario>.github.io/paraty-passeios/` no Safari do iPhone → **Compartilhar → Adicionar à Tela de Início**.

## 2. Como Compartilhar e Enviar para a IA
- **Entre os 2 iPhones (sem backend):** cada toque atualiza a URL (`#s=...`). Toque em **Enviar p/ Anna (WhatsApp)** para mandar o link atualizado com tudo marcado.
- **Enviar para o Antigravity:** toque em **Exportar JSON** (gera `paraty_escolhas_casal.json`) ou **Copiar Resumo** e envie no chat.

## 3. Tempo Real Automático (Opcional — Cloudflare Worker + KV Grátis)
Para sincronização automática entre os 2 celulares e leitura direta pela IA:
1. No painel da Cloudflare, crie um Worker com o código de `cloudflare-worker/worker.js`.
2. Crie um **KV Namespace** e faça binding com o nome `PARATY_KV`.
3. Adicione a variável/secret `COUPLE_PIN` (ex.: código do casal).
4. No app, toque em **Sync ⚙️** e informe a URL do Worker + o PIN.
