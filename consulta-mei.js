
const form = document.querySelector('#consulta-cnpj');
const input = document.querySelector('#cnpj');
const button = form.querySelector('button');
const status = document.querySelector('#consulta-status');
const result = document.querySelector('#consulta-resultado');

async function consultar(cnpj) {
  const providers = [
    {
      url: 'https://brasilapi.com.br/api/cnpj/v1/',
      normalize: data => [data.descricao_situacao_cadastral, data.opcao_pelo_mei, data.data_exclusao_do_mei]
    },
    {
      url: 'https://receitaws.com.br/v1/cnpj/',
      normalize: data => [data.situacao, data.simei?.optante, data.simei?.data_exclusao]
    }
  ];
  let partial;
  for (const provider of providers) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const response = await fetch(provider.url + cnpj, {
        signal: controller.signal, headers: { Accept: 'application/json' }
      });
      if (!response.ok) continue;
      const data = await response.json();
      if (data.status === 'ERROR' || String(data.cnpj ?? '').replace(/[./-]/g, '') !== cnpj) continue;
      const [cadastro, optanteMei, exclusao] = provider.normalize(data);
      const entry = { cadastro, optanteMei, exclusao };
      if (cadastro && typeof optanteMei === 'boolean') return entry;
      if (cadastro || typeof optanteMei === 'boolean') partial ??= entry;
    } catch {
      // Try the next provider when the request is unavailable.
    } finally {
      clearTimeout(timer);
    }
  }
  if (partial) return partial;
  throw new Error('Consulta indisponível');
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  result.hidden = true;
  const cnpj = input.value.trim().replace(/[./-]/g, '');
  if (!/^\d{14}$/.test(cnpj)) {
    status.textContent = 'Informe um CNPJ numérico de 14 dígitos.';
    input.focus();
    return;
  }
  button.disabled = true;
  input.readOnly = true;
  status.textContent = 'Consultando…';
  try {
    const info = await consultar(cnpj);
    let enquadramento = 'Informação indisponível';
    if (info.optanteMei === true) enquadramento = 'Enquadrado no SIMEI';
    if (info.optanteMei === false) enquadramento = info.exclusao ? 'Não optante, com exclusão registrada' : 'Não consta como optante do SIMEI';
    document.querySelector('#cadastro').textContent = info.cadastro || 'Informação indisponível';
    document.querySelector('#enquadramento').textContent = enquadramento;
    result.hidden = false;
    status.textContent = 'Consulta concluída.';
  } catch {
    status.textContent = 'Não foi possível consultar agora. Tente novamente ou use o canal oficial abaixo.';
  } finally {
    button.disabled = false;
    input.readOnly = false;
  }
});
