import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '..', '..');

const isVercel = Boolean(process.env.VERCEL);

if (!isVercel) {
  dotenv.config({ path: path.join(backendRoot, '.env') });
}

function parseBoolean(value, fallback = false) {
  if (value === undefined || value === '') return fallback;
  return String(value).toLowerCase() === 'true';
}

function parseNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function stripTrailingSlash(url) {
  return String(url || '').trim().replace(/\/+$/, '');
}

function resolvePublicUrl() {
  const explicit = stripTrailingSlash(process.env.APP_PUBLIC_URL);
  if (explicit) return explicit;

  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${stripTrailingSlash(process.env.VERCEL_PROJECT_PRODUCTION_URL)}`;
  }
  if (process.env.VERCEL_URL) {
    return `https://${stripTrailingSlash(process.env.VERCEL_URL)}`;
  }

  return '';
}

function buildCorsOrigins() {
  const raw = process.env.CORS_ORIGIN;
  if (raw && raw.trim() === '*') return '*';

  const origins = new Set(
    (raw || 'http://localhost:5500,http://127.0.0.1:5500')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean)
  );

  if (process.env.VERCEL_URL) {
    origins.add(`https://${process.env.VERCEL_URL}`);
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    origins.add(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  }
  const publicUrl = resolvePublicUrl();
  if (publicUrl) {
    origins.add(publicUrl);
  }

  return [...origins];
}

function resolveOrdersStoragePath() {
  const tmpDefault = path.join(os.tmpdir(), 'portal-mei-pedidos.json');
  const customPath = (process.env.ORDERS_STORAGE_PATH || '').trim();

  if (isVercel) {
    if (customPath && path.isAbsolute(customPath) && customPath.startsWith(os.tmpdir())) {
      return customPath;
    }
    return tmpDefault;
  }

  if (customPath) {
    return path.isAbsolute(customPath)
      ? customPath
      : path.resolve(backendRoot, customPath);
  }

  return path.resolve(backendRoot, './data/pedidos.json');
}

const mpAccessToken = (process.env.MP_ACCESS_TOKEN || '').trim();
const mpSandboxDefault = mpAccessToken ? mpAccessToken.startsWith('TEST-') : true;
const paymentEnabledFlag = parseBoolean(process.env.PAYMENT_ENABLED, true);

export const env = {
  backendRoot,
  isVercel,
  port: parseNumber(process.env.PORT, 3001),
  nodeEnv: process.env.NODE_ENV || (isVercel ? 'production' : 'development'),
  appPublicUrl: resolvePublicUrl(),
  corsOrigin: buildCorsOrigins(),
  externalApis: {
    brasilApiCnpjUrl: stripTrailingSlash(
      process.env.BRASIL_API_CNPJ_URL || 'https://brasilapi.com.br/api/cnpj/v1'
    ),
    receitaWsCnpjUrl: stripTrailingSlash(
      process.env.RECEITA_WS_CNPJ_URL || 'https://receitaws.com.br/v1/cnpj'
    ),
    viaCepUrl: stripTrailingSlash(
      process.env.VIACEP_URL || 'https://viacep.com.br/ws'
    ),
    timeoutMs: parseNumber(process.env.EXTERNAL_API_TIMEOUT_MS, 4000)
  },
  support: {
    whatsappNumber: (process.env.WHATSAPP_NUMBER || '5546991061436').replace(/\D/g, ''),
    consultoriaUrl:
      process.env.CONSULTORIA_URL ||
      'https://avanco-mei-consultoria.wanderleyjoaquim2002.chatgpt.site/#/consultoria/'
  },
  mercadoPago: {
    enabled: Boolean(mpAccessToken && paymentEnabledFlag),
    accessToken: mpAccessToken,
    publicKey: (process.env.MP_PUBLIC_KEY || '').trim(),
    webhookSecret: (process.env.MP_WEBHOOK_SECRET || '').trim(),
    sandbox: parseBoolean(process.env.MP_SANDBOX, mpSandboxDefault),
    pixExpirationMinutes: clamp(parseNumber(process.env.MP_PIX_EXPIRATION_MINUTES, 30), 30, 43200),
    timeoutMs: parseNumber(process.env.MP_TIMEOUT_MS, 10000)
  },
  storage: {
    mode: isVercel ? 'ephemeral-tmp' : 'local-file',
    ordersPath: resolveOrdersStoragePath(),
    ocupacoesPath: path.join(backendRoot, 'data', 'ocupacoes-mei.json')
  }
};
