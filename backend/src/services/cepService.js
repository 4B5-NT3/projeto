import { env } from '../config/env.js';
import { AppError } from '../middlewares/errorHandler.js';

export function sanitizeCep(raw) {
  return String(raw || '').trim().replace(/\D/g, '');
}

export function createCepService({ fetchImpl = fetch, config = env.externalApis } = {}) {
  async function consultarCep(rawCep) {
    const cep = sanitizeCep(rawCep);
    if (!/^\d{8}$/.test(cep)) {
      throw new AppError('Informe um CEP numérico de 8 dígitos.', 400);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs);

    try {
      const response = await fetchImpl(`${config.viaCepUrl}/${cep}/json/`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' }
      });

      if (!response.ok) {
        throw new AppError('Serviço de CEP temporariamente indisponível.', 502);
      }

      const data = await response.json();
      if (data.erro) {
        throw new AppError('CEP não encontrado.', 404);
      }

      return {
        cep: data.cep || `${cep.slice(0, 5)}-${cep.slice(5)}`,
        logradouro: data.logradouro || '',
        complemento: data.complemento || '',
        bairro: data.bairro || '',
        cidade: data.localidade || '',
        estado: data.uf || ''
      };
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError('Não foi possível consultar o CEP no momento.', 502);
    } finally {
      clearTimeout(timer);
    }
  }

  return { consultarCep };
}
