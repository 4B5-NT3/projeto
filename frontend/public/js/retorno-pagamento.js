(() => {
  const statusBox = document.querySelector('#retorno-status');
  const detailsList = document.querySelector('#retorno-detalhes');
  if (!statusBox || !detailsList) return;

  const params = new URLSearchParams(window.location.search);
  const queryStatus = (params.get('collection_status') || params.get('status') || '').toLowerCase();
  const paymentId = params.get('payment_id') || params.get('collection_id') || '';
  const protocolo = params.get('protocolo') || params.get('external_reference') || '';

  const STATUS_COPY = {
    approved: {
      title: 'Pagamento aprovado! Seu pedido foi confirmado.',
      tone: 'approved'
    },
    authorized: {
      title: 'Pagamento autorizado pelo Mercado Pago.',
      tone: 'approved'
    },
    pending: {
      title: 'Pagamento pendente de confirmação pelo Mercado Pago.',
      tone: 'pending'
    },
    in_process: {
      title: 'Pagamento em análise pelo Mercado Pago.',
      tone: 'pending'
    },
    failure: {
      title: 'O pagamento não foi concluído. Você pode tentar novamente.',
      tone: 'error'
    },
    rejected: {
      title: 'O pagamento foi recusado. Você pode tentar novamente.',
      tone: 'error'
    },
    cancelled: {
      title: 'O pagamento foi cancelado.',
      tone: 'error'
    }
  };

  function renderStatus(code, extra = {}) {
    const copy = STATUS_COPY[code] || {
      title: 'Recebemos o retorno do Mercado Pago.',
      tone: 'pending'
    };

    statusBox.textContent = copy.title;
    statusBox.className = `payment-status ${copy.tone}`;

    detailsList.replaceChildren();
    const entries = [
      ['Protocolo', extra.protocolo || protocolo],
      ['ID do pagamento (Mercado Pago)', extra.paymentId || paymentId],
      ['Serviço', extra.servicoTitulo || ''],
      ['Valor', extra.valorFormatado || ''],
      ['Status', extra.mpStatus || code || '']
    ];

    for (const [label, value] of entries) {
      if (!value) continue;
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = label;
      dd.textContent = value;
      detailsList.append(dt, dd);
    }
    detailsList.hidden = detailsList.children.length === 0;
  }

  async function init() {
    renderStatus(queryStatus);

    if (paymentId && paymentId !== 'null') {
      try {
        const info = await window.PortalMeiApi.consultarStatusPagamento(paymentId);
        renderStatus(info.status, {
          protocolo: info.protocolo || protocolo,
          paymentId: info.paymentId,
          mpStatus: info.status
        });
        return;
      } catch {
        // Mantém exibição baseada nos parâmetros de retorno se a consulta falhar.
      }
    }

    if (protocolo) {
      try {
        const pedido = await window.PortalMeiApi.consultarPedido(protocolo);
        renderStatus(pedido.pagamento?.mpStatus || queryStatus, {
          protocolo: pedido.protocolo,
          paymentId: pedido.pagamento?.mpPaymentId || paymentId,
          servicoTitulo: pedido.servicoTitulo,
          valorFormatado: pedido.valorFormatado,
          mpStatus: pedido.pagamento?.mpStatus || pedido.status
        });
      } catch {
        // Sem ação adicional necessária.
      }
    }
  }

  init();
})();
