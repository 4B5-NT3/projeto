import crypto from 'node:crypto';
import { MercadoPagoConfig, Payment, Preference } from 'mercadopago';
import { env } from '../config/env.js';
import { AppError } from '../middlewares/errorHandler.js';

function isHttpsUrl(url) {
  return typeof url === 'string' && /^https:\/\/.+/i.test(url.trim());
}

function stripTrailingSlash(url) {
  return String(url || '').trim().replace(/\/+$/, '');
}

function splitFullName(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: 'Cliente', lastName: 'MEI' };
  if (parts.length === 1) return { firstName: parts[0], lastName: '' };
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(' ')
  };
}

function parseBrazilianPhone(rawPhone) {
  let digits = String(rawPhone || '').replace(/\D/g, '');
  if (digits.length >= 12 && digits.startsWith('55')) {
    digits = digits.slice(2);
  }
  if (digits.length < 10) return null;
  return {
    area_code: digits.slice(0, 2),
    number: digits.slice(2, 11)
  };
}

function parseSignatureHeader(headerValue) {
  const result = { ts: '', v1: '' };
  if (!headerValue) return result;
  for (const part of String(headerValue).split(',')) {
    const [rawKey, ...rest] = part.split('=');
    const key = rawKey?.trim();
    const val = rest.join('=').trim();
    if (key === 'ts') result.ts = val;
    if (key === 'v1') result.v1 = val;
  }
  return result;
}

export function mapMercadoPagoStatusToOrderStatus(mpStatus) {
  switch (mpStatus) {
    case 'approved':
    case 'authorized':
      return 'pago';
    case 'pending':
    case 'in_process':
    case 'in_mediation':
      return 'aguardando_pagamento';
    case 'rejected':
      return 'recusado';
    case 'cancelled':
      return 'cancelado';
    case 'refunded':
    case 'charged_back':
      return 'reembolsado';
    default:
      return 'aguardando_pagamento';
  }
}

export function createMercadoPagoService({
  config = env.mercadoPago,
  appPublicUrl = env.appPublicUrl,
  paymentClient = null,
  preferenceClient = null
} = {}) {
  let cachedPaymentClient = paymentClient;
  let cachedPreferenceClient = preferenceClient;

  function isAvailable() {
    if (cachedPaymentClient || cachedPreferenceClient) return Boolean(config.enabled);
    return Boolean(config.enabled && config.accessToken);
  }

  function getClients() {
    if (!isAvailable()) {
      throw new AppError(
        'Pagamento via Mercado Pago ainda não está configurado neste ambiente (defina MP_ACCESS_TOKEN).',
        503
      );
    }

    if (!cachedPaymentClient || !cachedPreferenceClient) {
      const mpConfig = new MercadoPagoConfig({
        accessToken: config.accessToken,
        options: { timeout: config.timeoutMs || 10000 }
      });
      cachedPaymentClient ??= new Payment(mpConfig);
      cachedPreferenceClient ??= new Preference(mpConfig);
    }

    return {
      payment: cachedPaymentClient,
      preference: cachedPreferenceClient
    };
  }

  function resolveBaseUrl(requestPublicUrl = '') {
    return stripTrailingSlash(appPublicUrl || requestPublicUrl);
  }

  function getPublicConfig() {
    return {
      provider: 'mercadopago',
      disponivel: isAvailable(),
      sandbox: Boolean(config.sandbox),
      publicKey: config.publicKey || ''
    };
  }

  function extractMpErrorMessage(err, fallback) {
    const apiMessage =
      err?.cause?.[0]?.description ||
      err?.message ||
      fallback;
    return typeof apiMessage === 'string' && apiMessage.trim() ? apiMessage.trim() : fallback;
  }

  async function criarPagamentoPix({ pedido, servico, pagador, requestPublicUrl = '' }) {
    const { payment } = getClients();

    if (servico.sobConsulta || !servico.precoCentavos) {
      throw new AppError('Este serviço possui valor sob consulta e não gera cobrança automática.', 400);
    }

    const email = String(pagador?.email || '').trim();
    if (!email) {
      throw new AppError('E-mail do pagador é obrigatório para gerar Pix.', 400);
    }

    const cpfDigits = String(pagador?.cpf || '').replace(/\D/g, '');
    const { firstName, lastName } = splitFullName(pagador?.nome);
    const expirationMinutes = Math.min(Math.max(Number(config.pixExpirationMinutes) || 30, 30), 43200);
    const dateOfExpiration = new Date(Date.now() + expirationMinutes * 60_000).toISOString();

    const payer = {
      email,
      first_name: firstName,
      ...(lastName ? { last_name: lastName } : {})
    };

    if (cpfDigits.length === 11) {
      payer.identification = {
        type: 'CPF',
        number: cpfDigits
      };
    }

    const body = {
      transaction_amount: Number((servico.precoCentavos / 100).toFixed(2)),
      description: `${servico.titulo} — Protocolo ${pedido.protocolo}`,
      payment_method_id: 'pix',
      external_reference: pedido.protocolo,
      date_of_expiration: dateOfExpiration,
      payer,
      metadata: {
        protocolo: pedido.protocolo,
        servico: servico.slug
      }
    };

    const publicBase = resolveBaseUrl(requestPublicUrl);
    if (isHttpsUrl(publicBase)) {
      body.notification_url = `${publicBase}/api/webhooks/mercadopago`;
    }

    try {
      const response = await payment.create({
        body,
        requestOptions: {
          idempotencyKey: crypto.randomUUID()
        }
      });

      const txData = response?.point_of_interaction?.transaction_data || {};
      const qrCodeBase64 = txData.qr_code_base64 || '';

      return {
        provider: 'mercadopago',
        paymentId: String(response.id),
        status: response.status || 'pending',
        statusDetail: response.status_detail || '',
        dateOfExpiration: response.date_of_expiration || dateOfExpiration,
        qrCode: txData.qr_code || '',
        qrCodeBase64,
        qrCodeDataUrl: qrCodeBase64 ? `data:image/png;base64,${qrCodeBase64}` : '',
        ticketUrl: txData.ticket_url || ''
      };
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(
        `Não foi possível gerar o Pix no Mercado Pago: ${extractMpErrorMessage(err, 'erro na comunicação.')}`,
        502
      );
    }
  }

  async function criarPreferenciaCheckoutPro({ pedido, servico, pagador, requestPublicUrl = '' }) {
    const { preference } = getClients();

    if (servico.sobConsulta || !servico.precoCentavos) {
      throw new AppError('Este serviço possui valor sob consulta e não gera checkout automático.', 400);
    }

    const { firstName, lastName } = splitFullName(pagador?.nome);
    const phone = parseBrazilianPhone(pagador?.telefone);
    const cpfDigits = String(pagador?.cpf || '').replace(/\D/g, '');

    const payer = {
      name: firstName,
      ...(lastName ? { surname: lastName } : {}),
      email: String(pagador?.email || '').trim(),
      ...(phone ? { phone } : {}),
      ...(cpfDigits.length === 11
        ? { identification: { type: 'CPF', number: cpfDigits } }
        : {})
    };

    const body = {
      items: [
        {
          id: servico.slug,
          title: servico.titulo,
          description: servico.descricao,
          quantity: 1,
          unit_price: Number((servico.precoCentavos / 100).toFixed(2)),
          currency_id: 'BRL'
        }
      ],
      payer,
      external_reference: pedido.protocolo,
      statement_descriptor: 'PORTAL MEI'
    };

    const publicBase = resolveBaseUrl(requestPublicUrl);
    if (publicBase) {
      const encodedProtocol = encodeURIComponent(pedido.protocolo);
      body.back_urls = {
        success: `${publicBase}/pagamento/retorno/?status=approved&protocolo=${encodedProtocol}`,
        pending: `${publicBase}/pagamento/retorno/?status=pending&protocolo=${encodedProtocol}`,
        failure: `${publicBase}/pagamento/retorno/?status=failure&protocolo=${encodedProtocol}`
      };
    }

    if (isHttpsUrl(publicBase)) {
      body.auto_return = 'approved';
      body.notification_url = `${publicBase}/api/webhooks/mercadopago`;
    }

    try {
      const response = await preference.create({
        body,
        requestOptions: {
          idempotencyKey: crypto.randomUUID()
        }
      });

      const checkoutUrl = config.sandbox
        ? response.sandbox_init_point || response.init_point || ''
        : response.init_point || response.sandbox_init_point || '';

      return {
        provider: 'mercadopago',
        preferenceId: String(response.id),
        initPoint: response.init_point || '',
        sandboxInitPoint: response.sandbox_init_point || '',
        checkoutUrl,
        sandbox: Boolean(config.sandbox)
      };
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(
        `Não foi possível criar o checkout no Mercado Pago: ${extractMpErrorMessage(err, 'erro na comunicação.')}`,
        502
      );
    }
  }

  async function consultarPagamento(paymentId) {
    const { payment } = getClients();
    const id = String(paymentId || '').trim();
    if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
      throw new AppError('ID de pagamento inválido.', 400);
    }

    try {
      const response = await payment.get({ id });
      return {
        provider: 'mercadopago',
        paymentId: String(response.id),
        status: response.status || 'pending',
        statusDetail: response.status_detail || '',
        externalReference: response.external_reference || '',
        paymentMethodId: response.payment_method_id || '',
        transactionAmount: response.transaction_amount ?? null,
        dateApproved: response.date_approved || null
      };
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(
        `Não foi possível consultar o status do pagamento: ${extractMpErrorMessage(err, 'erro na comunicação.')}`,
        502
      );
    }
  }

  function validarAssinaturaWebhook({ xSignature, xRequestId, dataId }) {
    const secret = config.webhookSecret;
    if (!secret) {
      return { valid: true, verifiedBySecret: false };
    }

    const { ts, v1 } = parseSignatureHeader(xSignature);
    if (!ts || !v1) {
      return { valid: false, verifiedBySecret: true };
    }

    const parts = [];
    if (dataId !== undefined && dataId !== null && String(dataId).trim() !== '') {
      parts.push(`id:${String(dataId).trim().toLowerCase()};`);
    }
    if (xRequestId) {
      parts.push(`request-id:${String(xRequestId).trim()};`);
    }
    if (ts) {
      parts.push(`ts:${ts};`);
    }

    const manifest = parts.join('');
    const computedHex = crypto
      .createHmac('sha256', secret)
      .update(manifest)
      .digest('hex');

    const expectedBuf = Buffer.from(computedHex, 'utf8');
    const receivedBuf = Buffer.from(v1.toLowerCase(), 'utf8');
    if (expectedBuf.length !== receivedBuf.length) {
      return { valid: false, verifiedBySecret: true };
    }

    return {
      valid: crypto.timingSafeEqual(expectedBuf, receivedBuf),
      verifiedBySecret: true
    };
  }

  return {
    isAvailable,
    getPublicConfig,
    criarPagamentoPix,
    criarPreferenciaCheckoutPro,
    consultarPagamento,
    validarAssinaturaWebhook
  };
}
