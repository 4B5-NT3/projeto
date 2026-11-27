import { env } from '../config/env.js';
import { SERVICOS_CATALOGO } from '../data/servicos.js';
import { AppError } from '../middlewares/errorHandler.js';

export function createServicosService({ paymentConfig = env.payment, supportConfig = env.support } = {}) {
  function buildPaymentInfo(servico) {
    if (servico.tipoFormulario === 'consulta') {
      return {
        disponivel: false,
        gratuito: true,
        sobConsulta: false,
        valorFormatado: servico.precoFormatado,
        pixQrUrl: '',
        pixCode: '',
        cardCheckoutUrl: ''
      };
    }

    const hasMethods = Boolean(
      paymentConfig.pixQrUrl || paymentConfig.pixCode || paymentConfig.cardCheckoutUrl
    );

    return {
      disponivel: Boolean(paymentConfig.enabled && hasMethods && !servico.sobConsulta),
      gratuito: false,
      sobConsulta: servico.sobConsulta,
      valorCentavos: servico.precoCentavos,
      valorFormatado: servico.precoFormatado,
      pixQrUrl: paymentConfig.enabled ? paymentConfig.pixQrUrl : '',
      pixCode: paymentConfig.enabled ? paymentConfig.pixCode : '',
      cardCheckoutUrl: paymentConfig.enabled ? paymentConfig.cardCheckoutUrl : ''
    };
  }

  function enrichServico(servico) {
    return {
      ...servico,
      pagamento: buildPaymentInfo(servico),
      atendimento: {
        whatsappNumber: supportConfig.whatsappNumber,
        whatsappUrl: `https://wa.me/${supportConfig.whatsappNumber}`,
        consultoriaUrl: supportConfig.consultoriaUrl
      }
    };
  }

  function listarServicos() {
    return SERVICOS_CATALOGO.map(enrichServico);
  }

  function obterServico(slug) {
    const found = SERVICOS_CATALOGO.find((item) => item.slug === slug);
    if (!found) {
      throw new AppError('Serviço não encontrado.', 404);
    }
    return enrichServico(found);
  }

  return { listarServicos, obterServico };
}
