import { env } from '../config/env.js';
import { AppError } from '../middlewares/errorHandler.js';

export function sanitizeCnpj(raw) {
  return String(raw || '').trim().replace(/[./-]/g, '');
}

export function formatEnquadramento(optanteMei, dataExclusaoMei) {
  if (optanteMei === true) return 'Enquadrado no SIMEI';
  if (optanteMei === false) {
    return dataExclusaoMei
      ? 'Não optante, com exclusão registrada'
      : 'Não consta como optante do SIMEI';
  }
  return 'Informação indisponível';
}

export function createCnpjService({ fetchImpl = fetch, config = env.externalApis } = {}) {
  const providers = [
    {
      name: 'BrasilAPI',
      buildUrl: (cnpj) => `${config.brasilApiCnpjUrl}/${cnpj}`,
      normalize: (data) => ({
        cadastro: data.descricao_situacao_cadastral || null,
        optanteMei: typeof data.opcao_pelo_mei === 'boolean' ? data.opcao_pelo_mei : null,
        exclusao: data.data_exclusao_do_mei || null
      })
    },
    {
      name: 'ReceitaWS',
      buildUrl: (cnpj) => `${config.receitaWsCnpjUrl}/${cnpj}`,
      normalize: (data) => ({
        cadastro: data.situacao || null,
        optanteMei: typeof data.simei?.optante === 'boolean' ? data.simei.optante : null,
        exclusao: data.simei?.data_exclusao || null
      })
    }
  ];

  async function consultarCnpj(rawCnpj) {
    const cnpj = sanitizeCnpj(rawCnpj);
    if (!/^\d{14}$/.test(cnpj)) {
      throw new AppError('Informe um CNPJ numérico de 14 dígitos.', 400);
    }

    let partial = null;

    for (const provider of providers) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), config.timeoutMs);

      try {
        const response = await fetchImpl(provider.buildUrl(cnpj), {
          signal: controller.signal,
          headers: { Accept: 'application/json' }
        });

        if (!response.ok) continue;
        const data = await response.json();
        const returnedCnpj = sanitizeCnpj(data.cnpj);
        if (data.status === 'ERROR' || returnedCnpj !== cnpj) continue;

        const normalized = provider.normalize(data);
        const entry = {
          cnpj,
          situacaoCadastral: normalized.cadastro || 'Informação indisponível',
          optanteMei: normalized.optanteMei,
          dataExclusaoMei: normalized.exclusao,
          enquadramento: formatEnquadramento(normalized.optanteMei, normalized.exclusao),
          orgaoResponsavel: 'Receita Federal do Brasil',
          dividas: 'Consulta de dívidas indisponível',
          provedor: provider.name
        };

        if (normalized.cadastro && typeof normalized.optanteMei === 'boolean') {
          return entry;
        }
        if (normalized.cadastro || typeof normalized.optanteMei === 'boolean') {
          partial ??= entry;
        }
      } catch {
        // Tenta o próximo provedor quando o serviço externo estiver indisponível.
      } finally {
        clearTimeout(timer);
      }
    }

    if (partial) return partial;

    throw new AppError(
      'Não foi possível consultar agora. Tente novamente ou use o canal oficial.',
      502
    );
  }

  return { consultarCnpj };
}
