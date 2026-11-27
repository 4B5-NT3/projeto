(() => {
  const form = document.querySelector('#request');
  const review = document.querySelector('#review');
  const paymentButton = document.querySelector('#open-payment');
  const payment = document.querySelector('#payment');
  if (!form || !review || !paymentButton || !payment) return;

  const serviceSlug = form.dataset.service || '';
  const statusEl = document.querySelector('#form-status');
  const protocolBox = payment.querySelector('#payment-protocolo');
  const priceEl = payment.querySelector('#payment-price');
  const messageEl = payment.querySelector('#payment-message');

  let lastOrder = null;

  function setStatus(message, isError = false) {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.classList.toggle('error', isError);
    statusEl.hidden = !message;
  }

  function renderReview() {
    review.replaceChildren();
    for (const [name, label] of [
      ['nome', 'Nome'],
      ['telefone', 'Telefone'],
      ['email', 'E-mail']
    ]) {
      const term = document.createElement('dt');
      const value = document.createElement('dd');
      term.textContent = label;
      value.textContent = form.elements[name].value.trim();
      review.append(term, value);
    }
    review.hidden = false;
    paymentButton.hidden = false;
  }

  function applyOrderToDialog(order) {
    if (protocolBox && order?.protocolo) {
      protocolBox.textContent = `Protocolo registrado: ${order.protocolo}`;
      protocolBox.hidden = false;
    }
    if (priceEl && order?.pagamento?.valorFormatado) {
      priceEl.textContent = order.pagamento.valorFormatado;
    }
    if (messageEl && order?.pagamento) {
      if (order.pagamento.sobConsulta) {
        messageEl.textContent =
          'O valor do suporte é confirmado com o atendimento antes de contratar.';
      } else if (order.pagamento.disponivel) {
        messageEl.textContent = 'Utilize os dados configurados abaixo para concluir o pagamento.';
      } else {
        messageEl.textContent =
          'O valor acima é pelo serviço privado. O pagamento ainda está indisponível nesta prévia.';
      }
    }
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
      applyOrderToDialog(lastOrder);
      payment.showModal();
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
        email: form.elements.email.value.trim()
      };

      lastOrder = await window.PortalMeiApi.criarPedido(payload);
      applyOrderToDialog(lastOrder);
      payment.showModal();
    } catch (error) {
      const details = error.details?.length ? ` (${error.details.join(' ')})` : '';
      setStatus(`${error.message || 'Erro ao registrar o pedido.'}${details}`, true);
    } finally {
      paymentButton.disabled = false;
      paymentButton.textContent = originalLabel;
    }
  });
})();
