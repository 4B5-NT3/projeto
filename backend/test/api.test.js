import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';

describe('Backend API - Portal MEI', () => {
  let server;
  let baseUrl;
  let tempDir;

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

    const app = createApp({
      fetchImpl: mockFetch,
      ordersStoragePath,
      paymentConfig: {
        enabled: true,
        pixQrUrl: 'https://exemplo.com/qr.png',
        pixCode: '000201PIXEXEMPLO',
        cardCheckoutUrl: 'https://exemplo.com/checkout'
      }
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

  it('retorna status ok em GET /api/health', async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.service, 'portal-mei-backend');
  });

  it('lista o catálogo de 7 serviços em GET /api/servicos', async () => {
    const res = await fetch(`${baseUrl}/servicos`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.servicos.length, 7);
    const abrirMei = body.servicos.find((s) => s.slug === 'abrir-mei');
    assert.equal(abrirMei.precoFormatado, 'R$ 129,90');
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
    assert.equal(digitsBody.provedor, 'BrasilAPI');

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

  it('cria e consulta pedido de serviço simples em POST/GET /api/pedidos', async () => {
    const createRes = await fetch(`${baseUrl}/pedidos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        servico: 'baixar-mei',
        nome: 'Maria Exemplo',
        telefone: '(46) 99106-1436',
        email: 'maria@exemplo.com'
      })
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.match(created.protocolo, /^MEI-\d{4}-[A-F0-9]{6}$/);
    assert.equal(created.pagamento.pixCode, '000201PIXEXEMPLO');

    const getRes = await fetch(`${baseUrl}/pedidos/${created.protocolo}`);
    assert.equal(getRes.status, 200);
    const fetched = await getRes.json();
    assert.equal(fetched.protocolo, created.protocolo);
    assert.equal(fetched.solicitante.nome, 'Maria Exemplo');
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
