# Acesso Portal MEI do Empreendedor

Projeto separado em duas camadas independentes: **`frontend/`** (camada visual em HTML/CSS/JS) e **`backend/`** (API REST e serviços em Node.js + Express com configuração via `.env`), pronto para rodar localmente ou fazer deploy na **Vercel**.

## Estrutura de pastas

```text
projeto/
├── api/
│   └── index.js                 # Entrypoint serverless da Vercel (reexporta o Express do backend)
├── vercel.json                  # Deploy único na Vercel (frontend estático + /api serverless)
├── backend/                     # Serviços, regras de negócio, integrações e .env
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
│   │   ├── routes/              # Rotas HTTP (/api/*)
│   │   ├── services/            # Serviços de CNPJ, CEP, ocupações, catálogo e pedidos
│   │   ├── app.js               # Fábrica da aplicação Express
│   │   └── server.js            # Inicialização do servidor HTTP local
│   └── test/
│       └── api.test.js          # Testes automatizados da API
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
│       ├── js/                  # Cliente HTTP (api.js) e scripts de tela
│       ├── servicos-mei/        # Páginas de cada serviço MEI
│       └── termos-e-condicoes/
├── scripts/dev.mjs              # Sobe backend e frontend juntos em desenvolvimento
└── package.json                 # Workspaces npm (backend + frontend)
```

## Configuração local (`.env`)

Os arquivos `.env` não são versionados no Git (estão no `.gitignore`). Use os modelos como base:

- **Backend (`backend/.env`):** copie `backend/.env.example` para `backend/.env` e ajuste porta, CORS, provedores externos, número de WhatsApp e credenciais/links de pagamento (`PAYMENT_ENABLED`, `PIX_QR_URL`, `PIX_CODE`, `CARD_CHECKOUT_URL`).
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

## Deploy na Vercel

### Opção 1 — Projeto único na raiz (recomendado)

Serve o **frontend** diretamente pela CDN da Vercel e o **backend** como Serverless Function em `/api/*` no mesmo domínio (sem precisar configurar CORS):

1. Importe este repositório no painel da Vercel deixando **Root Directory** na raiz (`.`).
2. A Vercel detectará automaticamente o [vercel.json](vercel.json), instalará os workspaces e fará o deploy de `frontend/public` + `api/index.js`.
3. Em **Settings → Environment Variables**, configure as variáveis que desejar (todas possuem defaults seguros para prévia):
   - `PAYMENT_ENABLED` (`false` ou `true`)
   - `PIX_QR_URL`
   - `PIX_CODE`
   - `CARD_CHECKOUT_URL`
   - `WHATSAPP_NUMBER`
   - `CONSULTORIA_URL`
   - `EXTERNAL_API_TIMEOUT_MS` (opcional, padrão `4000`)

> **Observação sobre pedidos na Vercel:** o sistema de arquivos serverless da Vercel é somente leitura fora de `/tmp`. Em produção na Vercel, `POST /api/pedidos` salva automaticamente em `/tmp/portal-mei-pedidos.json` (armazenamento temporário/efêmero entre execuções). Para histórico persistente em produção, conecte um banco de dados (ex.: Vercel Postgres, Neon ou Supabase) em `backend/src/services/pedidosService.js`.

### Opção 2 — Dois projetos separados na Vercel (`backend` e `frontend`)

- **Projeto Backend:** importe o repositório com **Root Directory** = `backend`. Em **Environment Variables**, defina `CORS_ORIGIN=https://seu-frontend.vercel.app` (além das variáveis de pagamento/atendimento).
- **Projeto Frontend:** importe o repositório com **Root Directory** = `frontend`. Em **Environment Variables**, defina `API_BASE_URL=https://seu-backend.vercel.app/api`.

## Endpoints do Backend (`/api`)

| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/api/health` | Verifica status, runtime e modo de armazenamento da API |
| `GET` | `/api/cnpj/:cnpj` | Consulta situação cadastral e enquadramento MEI (BrasilAPI com fallback ReceitaWS) |
| `GET` | `/api/cep/:cep` | Consulta endereço por CEP (ViaCEP) |
| `GET` | `/api/servicos` | Lista catálogo de serviços e status de pagamento |
| `GET` | `/api/servicos/:slug` | Detalhes de um serviço específico |
| `GET` | `/api/ocupacoes?q=` | Lista (e filtra) as 467 ocupações permitidas ao MEI |
| `POST` | `/api/pedidos` | Valida e registra um pedido de serviço, retornando protocolo e dados de pagamento |
| `GET` | `/api/pedidos/:protocolo` | Consulta resumo de um pedido registrado |

## Testes

```bash
npm test
```
