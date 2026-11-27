(() => {
  const STATUS_LABELS = {
    approved: { text: 'Pagamento aprovado pelo Mercado Pago!', tone: 'approved' },
    authorized: { text: 'Pagamento autorizado pelo Mercado Pago.', tone: 'approved' },
    pending: { text: 'Aguardando confirmação do pagamento no Mercado Pago…', tone: 'pending' },
    in_process: { text: 'Pagamento em análise pelo Mercado Pago…', tone: 'pending' },
    rejected: { text: 'Pagamento recusado. Você pode tentar novamente.', tone: 'error' },
    cancelled: { text: 'Pagamento cancelado ou expirado.', tone: 'error' },
    refunded: { text: 'Pagamento reembolsado.', tone: 'pending' }
  };

  function formatExpiration(isoDate) {
    if (!isoDate) return '';
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function createController(dialog) {
    if (!dialog) {
      return { openForOrder() {} };
    }

    const priceEl = dialog.querySelector('#payment-price');
    const protocolEl = dialog.querySelector('#payment-protocolo');
    const sandboxBadge = dialog.querySelector('#mp-sandbox-badge');
    const messageEl = dialog.querySelector('#payment-message');

    const pixDetails = dialog.querySelector('details[data-method="pix"]');
    const pixPending = dialog.querySelector('#pix-pending');
    const pixQrEl = dialog.querySelector('#pix-qr');
    const pixCopyArea = dialog.querySelector('#pix-copy-area');
    const pixCodeEl = dialog.querySelector('#pix-code');
    const copyPixBtn = dialog.querySelector('#copy-pix');
    const copyStatusEl = dialog.querySelector('#copy-status');
    const pixExpirationEl = dialog.querySelector('#pix-expiration');
    const pixTicketEl = dialog.querySelector('#pix-ticket');
    const pixStatusEl = dialog.querySelector('#pix-payment-status');
    const checkPixBtn = dialog.querySelector('#check-pix-status');

    const cardDetails = dialog.querySelector('details[data-method="card"]');
    const cardPending = dialog.querySelector('#card-pending');
    const cardCheckoutArea = dialog.querySelector('#card-checkout-area');
    const cardCheckoutLink = dialog.querySelector('#card-checkout');

    let currentOrder = null;
    let currentPix = null;
    let currentCheckout = null;
    let pollTimer = null;
    let loadingPix = false;
    let loadingCheckout = false;

    function stopPolling() {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    }

    function setPixStatus(mpStatus, customText = '') {
      if (!pixStatusEl) return;
      const mapped = STATUS_LABELS[mpStatus] || {
        text: customText || `Status: ${mpStatus}`,
        tone: 'pending'
      };
      pixStatusEl.textContent = customText || mapped.text;
      pixStatusEl.className = `payment-status ${mapped.tone}`;
      pixStatusEl.hidden = false;
    }

    function resetSections() {
      stopPolling();
      currentPix = null;
      currentCheckout = null;
      loadingPix = false;
      loadingCheckout = false;

      if (pixQrEl) {
        pixQrEl.removeAttribute('src');
        pixQrEl.hidden = true;
      }
      if (pixCopyArea) pixCopyArea.hidden = true;
      if (pixCodeEl) pixCodeEl.value = '';
      if (copyStatusEl) copyStatusEl.textContent = '';
      if (pixExpirationEl) {
        pixExpirationEl.textContent = '';
        pixExpirationEl.hidden = true;
      }
      if (pixTicketEl) {
        pixTicketEl.removeAttribute('href');
        pixTicketEl.hidden = true;
      }
      if (pixStatusEl) pixStatusEl.hidden = true;
      if (checkPixBtn) checkPixBtn.hidden = true;
      if (pixPending) {
        pixPending.textContent = 'Gerando QR Code Pix no Mercado Pago…';
        pixPending.hidden = false;
      }

      if (cardCheckoutArea) cardCheckoutArea.hidden = true;
      if (cardCheckoutLink) cardCheckoutLink.removeAttribute('href');
      if (cardPending) {
        cardPending.textContent = 'Abra esta opção para gerar o checkout seguro do Mercado Pago.';
        cardPending.hidden = false;
      }
    }

    async function refreshPixStatus(manual = false) {
      if (!currentPix?.paymentId) return;
      if (manual && checkPixBtn) {
        checkPixBtn.disabled = true;
        checkPixBtn.textContent = 'Verificando…';
      }
      try {
        const info = await window.PortalMeiApi.consultarStatusPagamento(currentPix.paymentId);
        currentPix.status = info.status;
        setPixStatus(info.status);
        if (['approved', 'authorized', 'rejected', 'cancelled', 'refunded'].includes(info.status)) {
          stopPolling();
          if (checkPixBtn && (info.status === 'approved' || info.status === 'authorized')) {
            checkPixBtn.hidden = true;
          }
        }
      } catch (err) {
        if (manual) {
          setPixStatus('error', err.message || 'Não foi possível consultar o status agora.');
        }
      } finally {
        if (manual && checkPixBtn) {
          checkPixBtn.disabled = false;
          checkPixBtn.textContent = 'Já paguei — verificar status';
        }
      }
    }

    function startPolling() {
      stopPolling();
      pollTimer = setInterval(() => {
        if (!dialog.open || !currentPix?.paymentId) {
          stopPolling();
          return;
        }
        refreshPixStatus(false);
      }, 5000);
    }

    async function ensurePix() {
      if (!currentOrder || currentPix || loadingPix) return;
      if (!currentOrder.pagamento?.disponivel) return;
      loadingPix = true;

      if (pixPending) {
        pixPending.textContent = 'Gerando QR Code Pix no Mercado Pago…';
        pixPending.hidden = false;
      }

      try {
        const pix = await window.PortalMeiApi.gerarPix(currentOrder.protocolo);
        currentPix = pix;

        if (pixQrEl && pix.qrCodeDataUrl) {
          pixQrEl.src = pix.qrCodeDataUrl;
          pixQrEl.hidden = false;
        }
        if (pixCodeEl && pix.qrCode) {
          pixCodeEl.value = pix.qrCode;
          if (pixCopyArea) pixCopyArea.hidden = false;
        }
        if (pixExpirationEl && pix.dateOfExpiration) {
          const formatted = formatExpiration(pix.dateOfExpiration);
          if (formatted) {
            pixExpirationEl.textContent = `Válido até ${formatted}`;
            pixExpirationEl.hidden = false;
          }
        }
        if (pixTicketEl && pix.ticketUrl) {
          pixTicketEl.href = pix.ticketUrl;
          pixTicketEl.hidden = false;
        }
        if (pixPending) pixPending.hidden = true;
        if (checkPixBtn) checkPixBtn.hidden = false;

        setPixStatus(pix.status || 'pending');
        if (pix.status === 'pending' || pix.status === 'in_process') {
          startPolling();
        }
      } catch (err) {
        if (pixPending) {
          pixPending.textContent =
            err.message || 'Não foi possível gerar o Pix no Mercado Pago.';
          pixPending.hidden = false;
        }
      } finally {
        loadingPix = false;
      }
    }

    async function ensureCheckout() {
      if (!currentOrder || currentCheckout || loadingCheckout) return;
      if (!currentOrder.pagamento?.disponivel) return;
      loadingCheckout = true;

      if (cardPending) {
        cardPending.textContent = 'Gerando link de Checkout Pro no Mercado Pago…';
        cardPending.hidden = false;
      }

      try {
        const checkout = await window.PortalMeiApi.gerarCheckoutCartao(currentOrder.protocolo);
        currentCheckout = checkout;

        if (cardCheckoutLink && checkout.checkoutUrl) {
          cardCheckoutLink.href = checkout.checkoutUrl;
          if (cardCheckoutArea) cardCheckoutArea.hidden = false;
          if (cardPending) cardPending.hidden = true;
        } else if (cardPending) {
          cardPending.textContent = 'Link de checkout indisponível no momento.';
        }
      } catch (err) {
        if (cardPending) {
          cardPending.textContent =
            err.message || 'Não foi possível criar o checkout no Mercado Pago.';
          cardPending.hidden = false;
        }
      } finally {
        loadingCheckout = false;
      }
    }

    copyPixBtn?.addEventListener('click', async () => {
      if (!pixCodeEl?.value) return;
      try {
        await navigator.clipboard.writeText(pixCodeEl.value);
        if (copyStatusEl) copyStatusEl.textContent = 'Código Pix copiado.';
      } catch {
        pixCodeEl.focus();
        pixCodeEl.select();
        if (copyStatusEl) copyStatusEl.textContent = 'Selecione e copie o código Pix manualmente.';
      }
    });

    checkPixBtn?.addEventListener('click', () => refreshPixStatus(true));

    pixDetails?.addEventListener('toggle', () => {
      if (pixDetails.open) ensurePix();
    });

    cardDetails?.addEventListener('toggle', () => {
      if (cardDetails.open) ensureCheckout();
    });

    dialog.addEventListener('close', stopPolling);

    function openForOrder(order) {
      const isSameOrder = currentOrder?.protocolo === order?.protocolo;
      currentOrder = order;

      if (!isSameOrder) {
        resetSections();
      }

      if (priceEl && order?.pagamento?.valorFormatado) {
        priceEl.textContent = order.pagamento.valorFormatado;
      }
      if (protocolEl && order?.protocolo) {
        protocolEl.textContent = `Protocolo registrado: ${order.protocolo}`;
        protocolEl.hidden = false;
      }
      if (sandboxBadge) {
        sandboxBadge.hidden = !(order?.pagamento?.disponivel && order?.pagamento?.sandbox);
      }

      const sobConsulta = Boolean(order?.pagamento?.sobConsulta);
      const disponivel = Boolean(order?.pagamento?.disponivel);

      if (sobConsulta) {
        if (messageEl) {
          messageEl.textContent =
            'O valor do suporte é confirmado com o atendimento antes de contratar.';
          messageEl.hidden = false;
        }
        if (pixDetails) pixDetails.hidden = true;
        if (cardDetails) cardDetails.hidden = true;
      } else if (!disponivel) {
        if (messageEl) {
          messageEl.textContent =
            'Pagamento via Mercado Pago ainda não ativado neste ambiente (configure MP_ACCESS_TOKEN no backend).';
          messageEl.hidden = false;
        }
        if (pixDetails) pixDetails.hidden = true;
        if (cardDetails) cardDetails.hidden = true;
      } else {
        if (messageEl) {
          messageEl.textContent = 'Pagamento processado com segurança pelo Mercado Pago.';
          messageEl.hidden = false;
        }
        if (pixDetails) pixDetails.hidden = false;
        if (cardDetails) cardDetails.hidden = false;
      }

      if (!dialog.open) {
        dialog.showModal();
      }

      if (disponivel && !sobConsulta) {
        if (pixDetails?.open) {
          ensurePix();
        } else if (cardDetails?.open) {
          ensureCheckout();
        }
      }
    }

    return { openForOrder };
  }

  window.PortalMeiPagamento = Object.freeze({ createController });
})();
