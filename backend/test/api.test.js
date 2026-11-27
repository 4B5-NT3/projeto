import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';

describe('Backend API - Portal MEI + Mercado Pago', () => {
  let server;
  let baseUrl;
  let tempDir;

  const WEBHOOK_SECRET = 'segredo-teste-webhook-mp';
  const mpCalls = {
    pixCreates: [],
    preferenceCreates: [],
    paymentGets: []
  };
  let mockPaymentStatusById = {};

  before(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'portal-mei-test-'));
    const ordersStoragePath = path.join(tempDir, 'pedidos.json');

    const mockFetch = async (url) => {
      if (url.includes('brasilapi.com.br') && url.endsWith('/11222333000181')) {
        return {
          ok: true,
          json: async () => ({
            cnpj: '11222333000181',
            descricao_situacao_cadastral: 'ATIVA',
            opcao_pelo_mei: true,
            data_exclusao_do_mei: null
          })
        };
      }
      if (url.includes('viacep.com.br') && url.includes('/01001000/json/')) {
        return {
          ok: true,
          json: async () => ({
            cep: '01001-000',
            logradouro: 'Praça da Sé',
            complemento: 'lado ímpar',
            bairro: 'Sé',
            localidade: 'São Paulo',
            uf: 'SP'
          })
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    };

    const mpPaymentClient = {
      async create({ body, requestOptions }) {
        mpCalls.pixCreates.push({ body, requestOptions });
        const id = 99887766;
        mockPaymentStatusById[String(id)] = {
          id,
          status: 'pending',
          status_detail: 'pending_waiting_transfer',
          external_reference: body.external_reference,
          payment_method_id: 'pix',
          transaction_amount: body.transaction_amount
        };
        return {
          id,
          status: 'pending',
          status_detail: 'pending_waiting_transfer',
          date_of_expiration: body.date_of_expiration,
          point_of_interaction: {
            type: 'PIX',
            transaction_data: {
              qr_code: '00020126580014br.gov.bcb.pix0136exemplo-mp',
              qr_code_base64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk',
              ticket_url: 'https://www.mercadopago.com.br/payments/99887766/ticket'
            }
          }
        };
      },
      async get({ id }) {
        mpCalls.paymentGets.push(String(id));
        const found = mockPaymentStatusById[String(id)];
        if (!found) {
          throw new Error('Pagamento não encontrado');
        }
        return found;
      }
    };

    const mpPreferenceClient = {
      async create({ body, requestOptions }) {
        mpCalls.preferenceCreates.push({ body, requestOptions });
        return {
          id: 'PREF-123456',
          init_point: 'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=PREF-123456',
          sandbox_init_point:
            'https://sandbox.mercadopago.com.br/checkout/v1/redirect?pref_id=PREF-123456'
        };
      }
    };

    const app = createApp({
      fetchImpl: mockFetch,
      ordersStoragePath,
      appPublicUrl: 'https://portal-mei.vercel.app',
      mercadoPagoConfig: {
        enabled: true,
        accessToken: 'TEST-token-secreto-nao-expor',
        publicKey: 'TEST-public-key-123',
        webhookSecret: WEBHOOK_SECRET,
        sandbox: true,
        pixExpirationMinutes: 30,
        timeoutMs: 5000
      },
      mpPaymentClient,
      mpPreferenceClient
    });

    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}/api`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('retorna status ok e status do Mercado Pago em GET /api/health', async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.paymentProvider, 'mercadopago');
    assert.equal(body.mercadoPagoConfigured, true);
  });

  it('expõe apenas configuração pública em GET /api/pagamentos/config (nunca o accessToken)', async () => {
    const res = await fetch(`${baseUrl}/pagamentos/config`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.provider, 'mercadopago');
    assert.equal(body.disponivel, true);
    assert.equal(body.publicKey, 'TEST-public-key-123');
    assert.equal('accessToken' in body, false);
    assert.equal('webhookSecret' in body, false);
  });

  it('lista o catálogo de 7 serviços em GET /api/servicos', async () => {
    const res = await fetch(`${baseUrl}/servicos`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.servicos.length, 7);
    const abrirMei = body.servicos.find((s) => s.slug === 'abrir-mei');
    assert.equal(abrirMei.precoFormatado, 'R$ 129,90');
    assert.equal(abrirMei.pagamento.provider, 'mercadopago');
    assert.equal(abrirMei.pagamento.disponivel, true);
  });

  it('retorna ocupações MEI em GET /api/ocupacoes com filtro', async () => {
    const allRes = await fetch(`${baseUrl}/ocupacoes`);
    assert.equal(allRes.status, 200);
    const allBody = await allRes.json();
    assert.ok(allBody.total > 400);

    const filteredRes = await fetch(`${baseUrl}/ocupacoes?q=barbeiro`);
    const filteredBody = await filteredRes.json();
    assert.ok(filteredBody.total >= 1);
    assert.ok(filteredBody.ocupacoes.some((o) => o.label.includes('BARBEIRO')));
  });

  it('consulta CNPJ válido e rejeita inválido em GET /api/cnpj/:cnpj', async () => {
    const invalidRes = await fetch(`${baseUrl}/cnpj/123`);
    assert.equal(invalidRes.status, 400);

    const digitsRes = await fetch(`${baseUrl}/cnpj/11222333000181`);
    assert.equal(digitsRes.status, 200);
    const digitsBody = await digitsRes.json();
    assert.equal(digitsBody.situacaoCadastral, 'ATIVA');
    assert.equal(digitsBody.enquadramento, 'Enquadrado no SIMEI');

    const formattedRes = await fetch(`${baseUrl}/cnpj/11.222.333/0001-81`);
    assert.equal(formattedRes.status, 200);
    const formattedBody = await formattedRes.json();
    assert.equal(formattedBody.cnpj, '11222333000181');
  });

  it('consulta CEP válido em GET /api/cep/:cep', async () => {
    const res = await fetch(`${baseUrl}/cep/01001-000`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.cidade, 'São Paulo');
    assert.equal(body.estado, 'SP');
  });

  it('cria pedido pago com CPF, gera Pix, gera Checkout Pro, valida Webhook HMAC e sincroniza status', async () => {
    // Rejeita serviço pago sem CPF
    const noCpfRes = await fetch(`${baseUrl}/pedidos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        servico: 'baixar-mei',
        nome: 'Maria Exemplo',
        telefone: '(46) 99106-1436',
        email: 'maria@exemplo.com'
      })
    });
    assert.equal(noCpfRes.status, 400);

    // Cria pedido válido com CPF
    const createRes = await fetch(`${baseUrl}/pedidos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        servico: 'baixar-mei',
        nome: 'Maria Exemplo',
        cpf: '123.456.789-01',
        telefone: '(46) 99106-1436',
        email: 'maria@exemplo.com'
      })
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.match(created.protocolo, /^MEI-\d{4}-[A-F0-9]{6}$/);

    // Gera Pix no Mercado Pago
    const pixRes = await fetch(`${baseUrl}/pagamentos/pix`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ protocolo: created.protocolo })
    });
    assert.equal(pixRes.status, 201);
    const pix = await pixRes.json();
    assert.equal(pix.paymentId, '99887766');
    assert.match(pix.qrCodeDataUrl, /^data:image\/png;base64,/);
    assert.ok(pix.qrCode.includes('br.gov.bcb.pix'));

    // Verifica payload enviado ao SDK do Mercado Pago
    assert.equal(mpCalls.pixCreates.length, 1);
    assert.equal(mpCalls.pixCreates[0].body.payment_method_id, 'pix');
    assert.equal(mpCalls.pixCreates[0].body.transaction_amount, 89.9);
    assert.equal(mpCalls.pixCreates[0].body.payer.identification.type, 'CPF');
    assert.equal(mpCalls.pixCreates[0].body.payer.identification.number, '12345678901');
    assert.equal(
      mpCalls.pixCreates[0].body.notification_url,
      'https://portal-mei.vercel.app/api/webhooks/mercadopago'
    );
    assert.ok(mpCalls.pixCreates[0].requestOptions.idempotencyKey);

    // Segunda chamada de Pix reutiliza a cobrança pendente (idempotente)
    const pixRepeatRes = await fetch(`${baseUrl}/pagamentos/pix`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ protocolo: created.protocolo })
    });
    assert.equal(pixRepeatRes.status, 200);
    assert.equal(mpCalls.pixCreates.length, 1);

    // Gera preferência Checkout Pro (Cartão)
    const checkoutRes = await fetch(`${baseUrl}/pagamentos/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ protocolo: created.protocolo })
    });
    assert.equal(checkoutRes.status, 201);
    const checkout = await checkoutRes.json();
    assert.equal(checkout.preferenceId, 'PREF-123456');
    assert.ok(checkout.checkoutUrl.includes('sandbox.mercadopago.com.br'));
    assert.equal(mpCalls.preferenceCreates[0].body.auto_return, 'approved');
    assert.ok(
      mpCalls.preferenceCreates[0].body.back_urls.success.includes('/pagamento/retorno/')
    );

    // Webhook com assinatura inválida deve retornar 401
    const badWebhookRes = await fetch(
      `${baseUrl}/webhooks/mercadopago?data.id=99887766&type=payment`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-request-id': 'req-123',
          'x-signature': 'ts=1704908010,v1=assinatura_invalida'
        },
        body: JSON.stringify({ type: 'payment', data: { id: '99887766' } })
      }
    );
    assert.equal(badWebhookRes.status, 401);

    // Simula aprovação do pagamento no Mercado Pago e dispara Webhook com assinatura HMAC-SHA256 válida
    mockPaymentStatusById['99887766'].status = 'approved';
    mockPaymentStatusById['99887766'].status_detail = 'accredited';

    const ts = '1704908010';
    const requestId = 'req-abc-999';
    const manifest = `id:99887766;request-id:${requestId};ts:${ts};`;
    const v1 = crypto.createHmac('sha256', WEBHOOK_SECRET).update(manifest).digest('hex');

    const goodWebhookRes = await fetch(
      `${baseUrl}/webhooks/mercadopago?data.id=99887766&type=payment`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-request-id': requestId,
          'x-signature': `ts=${ts},v1=${v1}`
        },
        body: JSON.stringify({ type: 'payment', action: 'payment.updated', data: { id: '99887766' } })
      }
    );
    assert.equal(goodWebhookRes.status, 200);
    const webhookBody = await goodWebhookRes.json();
    assert.equal(webhookBody.received, true);
    assert.equal(webhookBody.verifiedBySecret, true);
    assert.equal(webhookBody.synced, true);
    assert.equal(webhookBody.pedidoStatus, 'pago');

    // Pedido agora consta como pago ao consultar
    const orderRes = await fetch(`${baseUrl}/pedidos/${created.protocolo}`);
    assert.equal(orderRes.status, 200);
    const orderData = await orderRes.json();
    assert.equal(orderData.status, 'pago');
    assert.equal(orderData.pagamento.mpStatus, 'approved');
  });

  it('valida campos obrigatórios no pedido de formalização (abrir-mei)', async () => {
    const badRes = await fetch(`${baseUrl}/pedidos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        servico: 'abrir-mei',
        nome: 'João Exemplo',
        telefone: '46991061436',
        email: 'joao@exemplo.com'
      })
    });
    assert.equal(badRes.status, 400);

    const goodRes = await fetch(`${baseUrl}/pedidos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        servico: 'abrir-mei',
        nome: 'João Exemplo',
        telefone: '(46) 99106-1436',
        email: 'joao@exemplo.com',
        cpf: '123.456.789-01',
        rg: '12.345.678-9',
        emissor: 'SSP — Secretaria de Segurança Pública',
        uf: 'PR',
        nascimento: '1990-05-10',
        capital: '1000',
        atuacao: 'Internet',
        principal: 'BARBEIRO INDEPENDENTE — 9602-5/01',
        cep: '01001-000',
        logradouro: 'Praça da Sé',
        numero: '100',
        bairro: 'Sé',
        cidade: 'São Paulo',
        estado: 'SP',
        confirmacoes: {
          confirmarDados: true,
          confirmarAssessoria: true,
          aceitarTermos: true
        }
      })
    });
    assert.equal(goodRes.status, 201);
    const created = await goodRes.json();
    assert.equal(created.servico.slug, 'abrir-mei');
  });
});
