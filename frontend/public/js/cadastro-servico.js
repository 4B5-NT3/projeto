(() => {
  const form = document.querySelector('#request');
  const review = document.querySelector('#review');
  const paymentButton = document.querySelector('#open-payment');
  const payment = document.querySelector('#payment');
  if (!form || !review || !paymentButton || !payment) return;

  const serviceSlug = form.dataset.service || '';
  const statusEl = document.querySelector('#form-status');
  const paymentController = window.PortalMeiPagamento?.createController(payment);

  const formatters = {
    cpf(value) {
      return value
        .replace(/\D/g, '')
        .slice(0, 11)
        .replace(/^(\d{3})(?=\d)/, '$1.')
        .replace(/^(\d{3}\.\d{3})(?=\d)/, '$1.')
        .replace(/^(\d{3}\.\d{3}\.\d{3})(?=\d)/, '$1-');
    },
    telefone(value) {
      let digits = value.replace(/\D/g, '');
      if (digits.length >= 12 && digits.startsWith('55')) digits = digits.slice(2);
      digits = digits.slice(0, 11);
      if (digits.length <= 2) return digits;
      const local = digits.slice(2);
      const prefixLength = digits.length === 11 ? 5 : 4;
      const prefix = local.slice(0, prefixLength);
      const suffix = local.slice(prefixLength);
      return `(${digits.slice(0, 2)}) ${prefix}${suffix ? `-${suffix}` : ''}`;
    }
  };

  for (const [name, format] of Object.entries(formatters)) {
    const field = form.elements[name];
    if (!field) continue;
    const applyMask = () => {
      const formatted = format(field.value);
      if (formatted !== field.value) field.value = formatted;
    };
    field.addEventListener('input', applyMask);
    field.addEventListener('change', applyMask);
  }

  let lastOrder = null;

  function setStatus(message, isError = false) {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.classList.toggle('error', isError);
    statusEl.hidden = !message;
  }

  function renderReview() {
    review.replaceChildren();
    const fields = [
      ['nome', 'Nome'],
      ...(form.elements.cpf ? [['cpf', 'CPF']] : []),
      ['telefone', 'Telefone'],
      ['email', 'E-mail']
    ];
    for (const [name, label] of fields) {
      const term = document.createElement('dt');
      const value = document.createElement('dd');
      term.textContent = label;
      value.textContent = form.elements[name].value.trim();
      review.append(term, value);
    }
    review.hidden = false;
    paymentButton.hidden = false;
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    setStatus('');
    lastOrder = null;
    renderReview();
  });

  form.addEventListener('input', () => {
    review.hidden = true;
    paymentButton.hidden = true;
    lastOrder = null;
    setStatus('');
  });

  paymentButton.addEventListener('click', async () => {
    if (lastOrder) {
      paymentController.openForOrder(lastOrder);
      return;
    }

    const originalLabel = paymentButton.textContent;
    paymentButton.disabled = true;
    paymentButton.textContent = 'Registrando…';
    setStatus('');

    try {
      const payload = {
        servico: serviceSlug,
        nome: form.elements.nome.value.trim(),
        telefone: form.elements.telefone.value.trim(),
        email: form.elements.email.value.trim(),
        ...(form.elements.cpf ? { cpf: form.elements.cpf.value.trim() } : {})
      };

      lastOrder = await window.PortalMeiApi.criarPedido(payload);
      paymentController.openForOrder(lastOrder);
    } catch (error) {
      const details = error.details?.length ? ` (${error.details.join(' ')})` : '';
      setStatus(`${error.message || 'Erro ao registrar o pedido.'}${details}`, true);
    } finally {
      paymentButton.disabled = false;
      paymentButton.textContent = originalLabel;
    }
  });
})();
