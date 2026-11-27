import { env } from '../config/env.js';
import { SERVICOS_CATALOGO } from '../data/servicos.js';
import { AppError } from '../middlewares/errorHandler.js';

export function createServicosService({
  mercadoPagoService = null,
  mercadoPagoConfig = env.mercadoPago,
  supportConfig = env.support
} = {}) {
  function isMercadoPagoAvailable() {
    if (mercadoPagoService) return mercadoPagoService.isAvailable();
    return Boolean(mercadoPagoConfig.enabled && mercadoPagoConfig.accessToken);
  }

  function buildPaymentInfo(servico) {
    if (servico.tipoFormulario === 'consulta') {
      return {
        provider: 'mercadopago',
        disponivel: false,
        sandbox: Boolean(mercadoPagoConfig.sandbox),
        gratuito: true,
        sobConsulta: false,
        valorCentavos: 0,
        valorFormatado: servico.precoFormatado
      };
    }

    const mpAvailable = isMercadoPagoAvailable();

    return {
      provider: 'mercadopago',
      disponivel: Boolean(mpAvailable && !servico.sobConsulta),
      sandbox: Boolean(mercadoPagoConfig.sandbox),
      gratuito: false,
      sobConsulta: servico.sobConsulta,
      valorCentavos: servico.precoCentavos,
      valorFormatado: servico.precoFormatado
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
