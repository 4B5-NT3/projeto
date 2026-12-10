import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import { AppError } from '../middlewares/errorHandler.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UF_SET = new Set([
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG',
  'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
]);

function cleanString(value, maxLength = 200) {
  return String(value ?? '').trim().slice(0, maxLength);
}

function generateProtocol() {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `MEI-${year}-${suffix}`;
}

export function createPedidosService({
  servicosService,
  storagePath = env.storage.ordersPath
} = {}) {
  let writeChain = Promise.resolve();

  async function readOrders() {
    try {
      const content = await fs.readFile(storagePath, 'utf8');
      const parsed = JSON.parse(content);
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      if (err.code === 'ENOENT') return [];
      throw err;
    }
  }

  async function withWriteLock(mutator) {
    let result;
    const operation = async () => {
      await fs.mkdir(path.dirname(storagePath), { recursive: true });
      const orders = await readOrders();
      result = await mutator(orders);
      await fs.writeFile(storagePath, JSON.stringify(orders, null, 2) + '\n', 'utf8');
    };
    writeChain = writeChain.then(operation, operation);
    await writeChain;
    return result;
  }

  function validatePayload(payload, servico) {
    const errors = [];

    const nome = cleanString(payload?.nome, 100);
    const email = cleanString(payload?.email, 160);
    const telefoneRaw = cleanString(payload?.telefone, 20);
    const telefoneDigits = telefoneRaw.replace(/\D/g, '');
    const cpf = cleanString(payload?.cpf, 14);
    const cpfDigits = cpf.replace(/\D/g, '');

    if (!nome) errors.push('Nome é obrigatório.');
    if (!EMAIL_REGEX.test(email)) errors.push('Informe um e-mail válido.');
    if (telefoneDigits.length < 10 || telefoneDigits.length > 13) {
      errors.push('Informe um telefone válido com DDD.');
    }

    // CPF obrigatório em serviços pagos para emissão de cobrança no Mercado Pago (Pix / antifraude)
    if (!servico.sobConsulta && servico.precoCentavos > 0) {
      if (cpfDigits.length !== 11) {
        errors.push('Informe um CPF válido com 11 dígitos.');
      }
    } else if (cpf && cpfDigits.length !== 11) {
      errors.push('CPF inválido.');
    }

    const dados = {
      nome,
      email,
      telefone: telefoneRaw,
      ...(cpfDigits.length === 11 ? { cpf } : {})
    };

    if (servico.tipoFormulario === 'completo') {
      const rg = cleanString(payload?.rg, 40);
      const emissor = cleanString(payload?.emissor, 120);
      const outroEmissor = cleanString(payload?.outroEmissor, 100);
      const uf = cleanString(payload?.uf, 2).toUpperCase();
      const nascimento = cleanString(payload?.nascimento, 20);
      const capital = cleanString(payload?.capital, 20);
      const atuacao = cleanString(payload?.atuacao, 80);
      const principal = cleanString(payload?.principal, 250);
      const secundaria = cleanString(payload?.secundaria, 250);
      const descricaoOcupacao = cleanString(payload?.descricaoOcupacao, 500);
      const cep = cleanString(payload?.cep, 9);
      const cepDigits = cep.replace(/\D/g, '');
      const logradouro = cleanString(payload?.logradouro, 120);
      const numero = cleanString(payload?.numero, 15);
      const complemento = cleanString(payload?.complemento, 80);
      const bairro = cleanString(payload?.bairro, 80);
      const cidade = cleanString(payload?.cidade, 80);
      const estado = cleanString(payload?.estado, 2).toUpperCase();

      if (!rg) errors.push('RG é obrigatório.');
      if (!emissor) errors.push('Órgão emissor é obrigatório.');
      if (emissor === 'outro' && !outroEmissor) {
        errors.push('Informe o outro órgão emissor.');
      }
      if (!UF_SET.has(uf)) errors.push('UF emissora inválida.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(nascimento)) {
        errors.push('Data de nascimento inválida.');
      }
      if (capital === '' || Number.isNaN(Number(capital)) || Number(capital) < 0) {
        errors.push('Capital social inválido.');
      }
      if (!atuacao) errors.push('Forma de atuação é obrigatória.');
      if (!principal && !descricaoOcupacao) errors.push('Selecione a ocupação principal ou descreva a atividade.');
      if (cepDigits.length !== 8) errors.push('Informe um CEP com 8 dígitos.');
      if (!logradouro) errors.push('Logradouro é obrigatório.');
      if (!numero) errors.push('Número do endereço é obrigatório.');
      if (!bairro) errors.push('Bairro é obrigatório.');
      if (!cidade) errors.push('Cidade é obrigatória.');
      if (!UF_SET.has(estado)) errors.push('Estado do endereço inválido.');

      const confirmacoes = payload?.confirmacoes || {};
      if (
        !confirmacoes.confirmarDados ||
        !confirmacoes.confirmarAssessoria ||
        !confirmacoes.aceitarTermos
      ) {
        errors.push('Todas as confirmações obrigatórias devem ser marcadas.');
      }

      Object.assign(dados, {
        rg,
        emissor: emissor === 'outro' ? outroEmissor : emissor,
        uf,
        nascimento,
        capital: Number(capital),
        atuacao,
        principal,
        descricaoOcupacao: descricaoOcupacao || null,
        secundaria: secundaria || null,
        endereco: {
          cep,
          logradouro,
          numero,
          complemento: complemento || null,
          bairro,
          cidade,
          estado
        },
        confirmacoes: {
          confirmarDados: Boolean(confirmacoes.confirmarDados),
          confirmarAssessoria: Boolean(confirmacoes.confirmarAssessoria),
          aceitarTermos: Boolean(confirmacoes.aceitarTermos)
        }
      });
    }

    if (errors.length > 0) {
      throw new AppError('Dados inválidos no cadastro do serviço.', 400, errors);
    }

    return dados;
  }

  async function criarPedido(payload) {
    const slug = cleanString(payload?.servico, 60);
    if (!slug) {
      throw new AppError('Informe o serviço desejado.', 400);
    }

    const servico = servicosService.obterServico(slug);
    if (servico.tipoFormulario === 'consulta') {
      throw new AppError('Este serviço utiliza a consulta gratuita de CNPJ.', 400);
    }

    const dadosValidados = validatePayload(payload, servico);

    const order = {
      protocolo: generateProtocol(),
      servicoSlug: servico.slug,
      servicoTitulo: servico.titulo,
      status: servico.pagamento.disponivel ? 'aguardando_pagamento' : 'registrado_previa',
      valorCentavos: servico.precoCentavos,
      valorFormatado: servico.precoFormatado,
      criadoEm: new Date().toISOString(),
      atualizadoEm: new Date().toISOString(),
      dados: dadosValidados,
      pagamentoMp: {
        mpPaymentId: null,
        mpPreferenceId: null,
        mpStatus: null,
        mpStatusDetail: null,
        pix: null,
        checkoutPro: null
      }
    };

    await withWriteLock((orders) => {
      orders.push(order);
    });

    return {
      protocolo: order.protocolo,
      status: order.status,
      criadoEm: order.criadoEm,
      servico: {
        slug: servico.slug,
        titulo: servico.titulo,
        precoFormatado: servico.precoFormatado,
        sobConsulta: servico.sobConsulta
      },
      pagamento: servico.pagamento
    };
  }

  async function obterPedidoInterno(protocolo) {
    const code = cleanString(protocolo, 40).toUpperCase();
    const orders = await readOrders();
    const found = orders.find((item) => item.protocolo === code);
    if (!found) {
      throw new AppError('Pedido não encontrado.', 404);
    }
    return found;
  }

  async function atualizarPagamentoPedido(protocolo, patch) {
    const code = cleanString(protocolo, 40).toUpperCase();
    if (!code) return null;

    return withWriteLock((orders) => {
      const index = orders.findIndex((item) => item.protocolo === code);
      if (index === -1) return null;

      const current = orders[index];
      const pagamentoMp = {
        ...(current.pagamentoMp || {}),
        ...(patch.pagamentoMp || {})
      };

      const updated = {
        ...current,
        ...(patch.status ? { status: patch.status } : {}),
        atualizadoEm: new Date().toISOString(),
        pagamentoMp
      };

      orders[index] = updated;
      return updated;
    });
  }

  async function consultarPedido(protocolo) {
    const found = await obterPedidoInterno(protocolo);
    return {
      protocolo: found.protocolo,
      servicoSlug: found.servicoSlug,
      servicoTitulo: found.servicoTitulo,
      status: found.status,
      valorFormatado: found.valorFormatado,
      criadoEm: found.criadoEm,
      atualizadoEm: found.atualizadoEm || found.criadoEm,
      pagamento: {
        mpPaymentId: found.pagamentoMp?.mpPaymentId || null,
        mpStatus: found.pagamentoMp?.mpStatus || null,
        mpStatusDetail: found.pagamentoMp?.mpStatusDetail || null
      },
      solicitante: {
        nome: found.dados.nome
      }
    };
  }

  return {
    criarPedido,
    consultarPedido,
    obterPedidoInterno,
    atualizarPagamentoPedido
  };
}
