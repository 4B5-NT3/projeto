import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '..', '..');

dotenv.config({ path: path.join(backendRoot, '.env') });

function parseBoolean(value, fallback = false) {
  if (value === undefined || value === '') return fallback;
  return String(value).toLowerCase() === 'true';
}

function parseNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseOrigins(value) {
  if (!value || value.trim() === '*') return '*';
  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function stripTrailingSlash(url) {
  return String(url || '').replace(/\/+$/, '');
}

const storageRelative = process.env.ORDERS_STORAGE_PATH || './data/pedidos.json';

export const env = {
  backendRoot,
  port: parseNumber(process.env.PORT, 3001),
  nodeEnv: process.env.NODE_ENV || 'development',
  corsOrigin: parseOrigins(process.env.CORS_ORIGIN || 'http://localhost:5500,http://127.0.0.1:5500'),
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
  payment: {
    enabled: parseBoolean(process.env.PAYMENT_ENABLED, false),
    pixQrUrl: (process.env.PIX_QR_URL || '').trim(),
    pixCode: (process.env.PIX_CODE || '').trim(),
    cardCheckoutUrl: (process.env.CARD_CHECKOUT_URL || '').trim()
  },
  storage: {
    ordersPath: path.isAbsolute(storageRelative)
      ? storageRelative
      : path.resolve(backendRoot, storageRelative),
    ocupacoesPath: path.join(backendRoot, 'data', 'ocupacoes-mei.json')
  }
};
