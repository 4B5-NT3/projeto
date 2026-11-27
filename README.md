# Acesso Portal MEI do Empreendedor

Projeto separado em duas camadas independentes: **`frontend/`** (camada visual em HTML/CSS/JS) e **`backend/`** (API REST e serviços em Node.js + Express com **Mercado Pago** e `.env`), pronto para rodar localmente ou na **Vercel**.

## Estrutura de pastas

```text
projeto/
├── api/
│   └── index.js                 # Entrypoint serverless da Vercel (reexporta o Express do backend)
├── vercel.json                  # Deploy único na Vercel (frontend estático + /api serverless)
├── backend/                     # Serviços, regras de negócio, Mercado Pago e .env
│   ├── api/index.js             # Entrypoint serverless para deploy separado do backend
│   ├── vercel.json              # Config da Vercel para deploy standalone do backend
│   ├── .env.example
│   ├── package.json
│   ├── data/
│   │   └── ocupacoes-mei.json   # Lista de 467 ocupações MEI (CNAEs)
│   ├── src/
│   │   ├── config/env.js        # Carregamento centralizado das variáveis de ambiente
│   │   ├── data/servicos.js     # Catálogo de serviços e preços
│   │   ├── middlewares/         # Tratamento padronizado de erros e 404
│   │   ├── routes/              # Rotas HTTP (/api/*, /api/pagamentos/*, /api/webhooks/mercadopago)
│   │   ├── services/            # Serviços de CNPJ, CEP, ocupações, pedidos e Mercado Pago
│   │   ├── app.js               # Fábrica da aplicação Express
│   │   └── server.js            # Inicialização do servidor HTTP local
│   └── test/
│       └── api.test.js          # Testes automatizados da API e Webhooks HMAC
├── frontend/                    # Camada visual (HTML, CSS e JS de interface)
│   ├── vercel.json              # Config da Vercel para deploy standalone do frontend
│   ├── scripts/build-config.mjs # Injeta API_BASE_URL em public/config.js no build (quando definida)
│   ├── .env.example
│   ├── package.json
│   ├── server.js                # Servidor estático local + injeção de /config.js via .env
│   └── public/
│       ├── index.html
│       ├── config.js            # Detecção automática: localhost:3001/api (dev) ou /api (produção)
│       ├── css/                 # Folhas de estilo separadas (main, servico, abrir-mei)
│       ├── js/                  # Cliente HTTP (api.js), pagamento-mp.js e scripts de tela
│       ├── pagamento/retorno/   # Página de retorno do Checkout Pro (Mercado Pago)
│       ├── servicos-mei/        # Páginas de cada serviço MEI
│       └── termos-e-condicoes/
├── scripts/dev.mjs              # Sobe backend e frontend juntos em desenvolvimento
└── package.json                 # Workspaces npm (backend + frontend)
```

## Integração com Mercado Pago

Seguindo a documentação oficial em [mercadopago.com.br/developers/pt](https://www.mercadopago.com.br/developers/pt), o projeto utiliza o SDK oficial `mercadopago` (v2) no **backend** (as credenciais privadas nunca vão para o frontend):

- **Pix (`POST /api/pagamentos/pix`):** cria cobrança via `/v1/payments` (`payment_method_id: "pix"`) com cabeçalho obrigatório `X-Idempotency-Key` (UUID v4), `date_of_expiration` (ISO 8601), `payer.email`, `payer.first_name`/`last_name` e `payer.identification` (CPF), retornando QR Code em Base64 (`qr_code_base64`), Pix Copia e Cola (`qr_code`) e `ticket_url`.
- **Cartão / Checkout Pro (`POST /api/pagamentos/checkout`):** cria preferência via `/checkout/preferences` com `items`, `payer`, `external_reference`, `back_urls` apontando para `/pagamento/retorno/`, `auto_return: "approved"` e `notification_url` (ativados automaticamente quando a URL pública for HTTPS).
- **Verificação de status (`GET /api/pagamentos/:paymentId/status`):** consulta o status real no Mercado Pago e sincroniza o pedido.
- **Webhooks (`POST /api/webhooks/mercadopago`):** valida a autenticidade da notificação usando assinatura **HMAC-SHA256** do cabeçalho `x-signature` (`id:[data.id];request-id:[x-request-id];ts:[ts];`) com `crypto.timingSafeEqual`, consulta o pagamento na API do Mercado Pago e atualiza o pedido.

### Como obter as credenciais no painel do Mercado Pago

1. Acesse [mercadopago.com.br/developers/panel](https://www.mercadopago.com.br/developers/panel) e clique em **Criar aplicação** (tipo: *Pagamentos online* → *Checkout Pro / Checkout Transparente*).
2. Em **Credenciais de teste** (ou **Credenciais de produção**, quando for ativar cobranças reais):
   - Copie o **Access Token** → coloque em `MP_ACCESS_TOKEN`.
   - *(Opcional)* Copie a **Public Key** → coloque em `MP_PUBLIC_KEY`.
   - Para testes use `MP_SANDBOX=true`; para produção mude para `MP_SANDBOX=false`.
3. Em **Webhooks → Configurar notificações** (após publicar na Vercel com HTTPS):
   - **URL de produção / teste:** `https://SEU-DOMINIO.vercel.app/api/webhooks/mercadopago`
   - **Eventos:** marque **`Pagamentos`** (`payment`).
   - Clique em **Salvar** e copie a **Assinatura secreta** gerada → coloque em `MP_WEBHOOK_SECRET`.

## Configuração local (`.env`)

Os arquivos `.env` não são versionados no Git (estão no `.gitignore`). Use os modelos como base:

- **Backend (`backend/.env`):** copie `backend/.env.example` para `backend/.env` e preencha `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `MP_SANDBOX`, etc.
- **Frontend (`frontend/.env`):** copie `frontend/.env.example` para `frontend/.env` e ajuste `PORT` e `API_BASE_URL`.

## Como executar localmente

1. Instale as dependências na raiz:
   ```bash
   npm install
   ```
2. Suba **backend + frontend** juntos em modo desenvolvimento:
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5500`
   - Backend API: `http://localhost:3001/api`

Também é possível rodar separadamente:
```bash
npm run dev:backend
npm run dev:frontend
```

## Deploy manual na Vercel

### Opção 1 — Projeto único na raiz *(Recomendado)*

Serve o frontend pela CDN da Vercel e o backend em `/api/*` no mesmo domínio (sem precisar configurar CORS):

1. No painel da Vercel (**Add New → Project**), importe o repositório mantendo **Root Directory** na raiz (`./`) e **Framework Preset** = `Other`.
2. Em **Settings → Environment Variables**, adicione:
   - `MP_ACCESS_TOKEN` = seu Access Token do Mercado Pago (`TEST-...` para testes ou `APP_USR-...` para produção)
   - `MP_WEBHOOK_SECRET` = Assinatura secreta de Webhooks do painel do Mercado Pago
   - `MP_SANDBOX` = `true` (testes) ou `false` (produção)
   - `MP_PUBLIC_KEY` *(opcional)*
   - `MP_PIX_EXPIRATION_MINUTES` = `30` *(opcional; mínimo 30, máximo 43200)*
   - `APP_PUBLIC_URL` = `https://SEU-DOMINIO.vercel.app` *(opcional; detectada automaticamente na Vercel)*
   - `WHATSAPP_NUMBER` = `5546991061436` *(opcional)*
3. Clique em **Deploy** e cadastre a URL `https://SEU-DOMINIO.vercel.app/api/webhooks/mercadopago` na aba **Webhooks** da aplicação no Mercado Pago.

> **Nota sobre persistência na Vercel:** na Vercel, o sistema de arquivos fora de `/tmp` é somente leitura. Por padrão, os pedidos são gravados em `/tmp/portal-mei-pedidos.json` (temporário entre execuções serverless). Para manter histórico definitivo de pedidos e webhooks em produção, substitua o armazenamento em `backend/src/services/pedidosService.js` por um banco de dados (ex.: Postgres/Neon/Supabase).

### Opção 2 — Dois projetos separados na Vercel (`backend` e `frontend`)

- **Projeto Backend:** Root Directory = `backend`. Defina as variáveis do Mercado Pago acima + `CORS_ORIGIN=https://seu-frontend.vercel.app` + `APP_PUBLIC_URL=https://seu-frontend.vercel.app`.
- **Projeto Frontend:** Root Directory = `frontend`. Defina `API_BASE_URL=https://seu-backend.vercel.app/api`.

## Endpoints do Backend (`/api`)

| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/api/health` | Status da API, runtime e se o Mercado Pago está configurado |
| `GET` | `/api/cnpj/:cnpj` | Consulta situação cadastral e enquadramento MEI (BrasilAPI / ReceitaWS) |
| `GET` | `/api/cep/:cep` | Consulta endereço por CEP (ViaCEP) |
| `GET` | `/api/servicos` | Catálogo de serviços e disponibilidade de pagamento |
| `GET` | `/api/servicos/:slug` | Detalhes de um serviço específico |
| `GET` | `/api/ocupacoes?q=` | Lista e filtra as 467 ocupações permitidas ao MEI |
| `POST` | `/api/pedidos` | Valida e registra o pedido (retorna protocolo) |
| `GET` | `/api/pedidos/:protocolo` | Consulta resumo e status de pagamento do pedido |
| `GET` | `/api/pagamentos/config` | Configuração pública do Mercado Pago (sem segredos) |
| `POST` | `/api/pagamentos/pix` | Gera cobrança Pix no Mercado Pago (QR Code Base64 + Copia e Cola) |
| `POST` | `/api/pagamentos/checkout` | Cria preferência Checkout Pro (Cartão) no Mercado Pago |
| `GET` | `/api/pagamentos/:paymentId/status` | Consulta e sincroniza o status do pagamento no Mercado Pago |
| `POST` | `/api/webhooks/mercadopago` | Recebe notificações do Mercado Pago com validação HMAC-SHA256 |

## Testes

```bash
npm test
```
