(() => {
  function getBaseUrl() {
    const configured = window.__APP_CONFIG__?.apiBaseUrl || 'http://localhost:3001/api';
    return String(configured).replace(/\/+$/, '');
  }

  async function request(endpoint, options = {}) {
    const response = await fetch(`${getBaseUrl()}${endpoint}`, {
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {})
      },
      ...options
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || 'Não foi possível concluir a requisição.');
      error.status = response.status;
      error.details = data.details || [];
      throw error;
    }

    return data;
  }

  window.PortalMeiApi = Object.freeze({
    getBaseUrl,
    consultarCnpj(cnpj) {
      const digits = String(cnpj || '').replace(/\D/g, '');
      return request(`/cnpj/${encodeURIComponent(digits)}`);
    },
    consultarCep(cep) {
      const digits = String(cep || '').replace(/\D/g, '');
      return request(`/cep/${encodeURIComponent(digits)}`);
    },
    listarServicos() {
      return request('/servicos');
    },
    obterServico(slug) {
      return request(`/servicos/${encodeURIComponent(slug)}`);
    },
    listarOcupacoes(query = '') {
      const suffix = query ? `?q=${encodeURIComponent(query)}` : '';
      return request(`/ocupacoes${suffix}`);
    },
    criarPedido(payload) {
      return request('/pedidos', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    }
  });
})();
