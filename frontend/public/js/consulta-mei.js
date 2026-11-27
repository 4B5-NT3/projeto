(() => {
  const form = document.querySelector('#consulta-cnpj');
  const input = document.querySelector('#cnpj');
  if (!form || !input) return;

  const button = form.querySelector('button');
  const status = document.querySelector('#consulta-status');
  const result = document.querySelector('#consulta-resultado');
  const cadastroEl = document.querySelector('#cadastro');
  const enquadramentoEl = document.querySelector('#enquadramento');

  form.addEventListener('submit', async (event) => {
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
      const info = await window.PortalMeiApi.consultarCnpj(cnpj);
      cadastroEl.textContent = info.situacaoCadastral || 'Informação indisponível';
      enquadramentoEl.textContent = info.enquadramento || 'Informação indisponível';
      result.hidden = false;
      status.textContent = 'Consulta concluída.';
    } catch (error) {
      status.textContent =
        error.status === 400
          ? error.message
          : 'Não foi possível consultar agora. Tente novamente ou use o canal oficial abaixo.';
    } finally {
      button.disabled = false;
      input.readOnly = false;
    }
  });
})();
