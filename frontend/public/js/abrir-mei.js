(() => {
  const form = document.querySelector('#request');
  if (!form) return;

  const serviceSlug = form.dataset.service || 'abrir-mei';
  const serviceTitle = form.dataset.serviceTitle || 'Assessoria para formalização do MEI';

  const formatters = {
    capital(value) {
      const digits = value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
      if (!digits) return '';
      const amount = digits.padStart(3, '0');
      const reais = amount.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
      return reais + ',' + amount.slice(-2);
    },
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
    },
    cep(value) {
      return value
        .replace(/\D/g, '')
        .slice(0, 8)
        .replace(/^(\d{5})(?=\d)/, '$1-');
    }
  };

  for (const [name, format] of Object.entries(formatters)) {
    const field = form.elements[name];
    if (!field) continue;

    const applyMask = () => {
      const original = field.value;
      const caret = field.selectionStart ?? original.length;
      const formatted = format(original);
      if (formatted === original) return;
      field.value = formatted;
      if (caret === original.length) return;
      let digitsBeforeCaret = original.slice(0, caret).replace(/\D/g, '').length;
      let position = 0;
      while (position < formatted.length && digitsBeforeCaret > 0) {
        if (/\d/.test(formatted[position])) digitsBeforeCaret--;
        position++;
      }
      field.setSelectionRange(position, position);
    };

    field.addEventListener('input', applyMask);
    field.addEventListener('change', applyMask);
  }

  const rg = form.elements.rg;
  if (rg) {
    rg.addEventListener('blur', () => {
      const number = rg.value.trim();
      rg.value = number.replace(/^(\d{1,2})(\d{3})(\d{3})([\dXx])$/, '$1.$2.$3-$4');
    });
  }

  const issuer = form.elements.emissor;
  const otherIssuer = form.elements.outroEmissor;
  function updateIssuer() {
    if (!issuer || !otherIssuer) return;
    const showOther = issuer.value === 'outro';
    otherIssuer.closest('label').hidden = !showOther;
    otherIssuer.disabled = !showOther;
    otherIssuer.required = showOther;
  }
  if (issuer) {
    issuer.addEventListener('change', updateIssuer);
    form.addEventListener('reset', () => queueMicrotask(updateIssuer));
    updateIssuer();
  }

  // Carrega lista de ocupações MEI do backend
  async function loadOcupacoes() {
    const principal = form.elements.principal;
    const secundaria = form.elements.secundaria;
    const ocupacoesStatus = document.querySelector('#ocupacoes-status');
    if (!principal || !secundaria) return;

    try {
      const { ocupacoes } = await window.PortalMeiApi.listarOcupacoes();
      const buildFragment = () => {
        const frag = document.createDocumentFragment();
        for (const item of ocupacoes) {
          const opt = document.createElement('option');
          opt.value = item.label;
          opt.textContent = item.label;
          frag.append(opt);
        }
        return frag;
      };

      principal.append(buildFragment());
      secundaria.append(buildFragment());
      if (ocupacoesStatus) ocupacoesStatus.textContent = '';
    } catch {
      if (ocupacoesStatus) {
        ocupacoesStatus.textContent =
          'Não foi possível carregar as ocupações do servidor. Verifique se o backend está em execução.';
      }
    }
  }
  loadOcupacoes();

  // Autocompletar endereço por CEP via backend
  const cepField = form.elements.cep;
  const cepStatus = document.querySelector('#cep-status');
  let lastQueriedCep = '';

  async function lookupCep() {
    if (!cepField) return;
    const digits = cepField.value.replace(/\D/g, '');
    if (digits.length !== 8 || digits === lastQueriedCep) return;
    lastQueriedCep = digits;

    if (cepStatus) cepStatus.textContent = 'Buscando endereço…';
    try {
      const endereco = await window.PortalMeiApi.consultarCep(digits);
      if (endereco.logradouro) form.elements.logradouro.value = endereco.logradouro;
      if (endereco.bairro) form.elements.bairro.value = endereco.bairro;
      if (endereco.cidade) form.elements.cidade.value = endereco.cidade;
      if (endereco.estado) form.elements.estado.value = endereco.estado;
      if (cepStatus) cepStatus.textContent = 'Endereço preenchido automaticamente.';
    } catch {
      if (cepStatus) {
        cepStatus.textContent = 'Não foi possível preencher pelo CEP. Você pode informar manualmente.';
      }
    }
  }

  if (cepField) {
    cepField.addEventListener('blur', lookupCep);
    cepField.addEventListener('input', () => {
      if (cepField.value.replace(/\D/g, '').length === 8) lookupCep();
    });
  }

  // Navegação por etapas
  const panels = [...form.querySelectorAll('.step')];
  const progressItems = [...document.querySelectorAll('#progress li')];
  const summaryEl = document.querySelector('#summary');
  const submitStatus = document.querySelector('#submit-status');
  let step = 0;
  let lastOrder = null;

  function show(index, focus = true) {
    step = index;
    panels.forEach((panel, position) => {
      panel.hidden = position !== index;
    });
    progressItems.forEach((item, position) => {
      item.classList.toggle('complete', position < index);
      item.toggleAttribute('data-current', position === index);
      if (position === index) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
    });
    if (focus) panels[index].querySelector('h2')?.focus();
  }

  function addSummary(label, value) {
    const term = document.createElement('dt');
    const detail = document.createElement('dd');
    term.textContent = label;
    detail.textContent = value;
    summaryEl.append(term, detail);
  }

  form.addEventListener('input', () => {
    lastOrder = null;
    if (submitStatus) {
      submitStatus.textContent = '';
      submitStatus.hidden = true;
    }
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (step === panels.length - 1) return;
    if (step === 2) {
      form.elements.principal.required = !form.elements.descricaoOcupacao.value.trim();
    }

    for (const field of panels[step].querySelectorAll('input,select,textarea')) {
      if (field.disabled) continue;
      if (field.tagName !== 'SELECT' && field.type !== 'radio' && field.type !== 'checkbox') {
        field.value = field.value.trim();
      }
      if (!field.reportValidity()) return;
    }

    if (step === 3) {
      summaryEl.replaceChildren();
      addSummary('Assunto', serviceTitle);
      addSummary('Nome', form.elements.nome.value);
      addSummary('E-mail', form.elements.email.value);
      addSummary('Telefone', form.elements.telefone.value);
      const summaryFields = [
        'cpf', 'rg', 'emissor', 'outroEmissor', 'uf', 'nascimento',
        'principal', 'secundaria', 'descricaoOcupacao', 'atuacao', 'capital',
        'cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'estado'
      ];
      for (const name of summaryFields) {
        const field = form.elements[name];
        if (!field.disabled && field.value) {
          addSummary(field.closest('label').firstChild.textContent.trim(), field.value);
        }
      }
    }

    show(step + 1);
  });

  for (const button of form.querySelectorAll('[data-back]')) {
    button.addEventListener('click', () => show(step - 1));
  }

  show(0, false);

  // Modal de pagamento integrado ao Mercado Pago
  const payment = document.querySelector('#payment');
  const openPaymentButton = document.querySelector('#open-payment');
  const paymentController = window.PortalMeiPagamento?.createController(payment);

  function buildPayload() {
    return {
      servico: serviceSlug,
      nome: form.elements.nome.value.trim(),
      email: form.elements.email.value.trim(),
      telefone: form.elements.telefone.value.trim(),
      cpf: form.elements.cpf.value.trim(),
      rg: form.elements.rg.value.trim(),
      emissor: form.elements.emissor.value,
      outroEmissor: form.elements.outroEmissor.disabled ? '' : form.elements.outroEmissor.value.trim(),
      uf: form.elements.uf.value,
      nascimento: form.elements.nascimento.value,
      capital: form.elements.capital.value.replaceAll('.', '').replace(',', '.'),
      atuacao: form.elements.atuacao.value,
      principal: form.elements.principal.value,
      secundaria: form.elements.secundaria.value,
      descricaoOcupacao: form.elements.descricaoOcupacao.value.trim(),
      cep: form.elements.cep.value.trim(),
      logradouro: form.elements.logradouro.value.trim(),
      numero: form.elements.numero.value.trim(),
      complemento: form.elements.complemento.value.trim(),
      bairro: form.elements.bairro.value.trim(),
      cidade: form.elements.cidade.value.trim(),
      estado: form.elements.estado.value,
      confirmacoes: {
        confirmarDados: form.elements.confirmarDados.checked,
        confirmarAssessoria: form.elements.confirmarAssessoria.checked,
        aceitarTermos: form.elements.aceitarTermos.checked
      }
    };
  }

  openPaymentButton?.addEventListener('click', async () => {
    if (lastOrder) {
      paymentController.openForOrder(lastOrder);
      return;
    }

    const originalText = openPaymentButton.textContent;
    openPaymentButton.disabled = true;
    openPaymentButton.textContent = 'Registrando…';
    if (submitStatus) {
      submitStatus.textContent = '';
      submitStatus.hidden = true;
    }

    try {
      lastOrder = await window.PortalMeiApi.criarPedido(buildPayload());
      paymentController.openForOrder(lastOrder);
    } catch (error) {
      if (submitStatus) {
        const details = error.details?.length ? ` (${error.details.join(' ')})` : '';
        submitStatus.textContent = `${error.message || 'Erro ao registrar o cadastro.'}${details}`;
        submitStatus.classList.add('error');
        submitStatus.hidden = false;
      }
    } finally {
      openPaymentButton.disabled = false;
      openPaymentButton.textContent = originalText;
    }
  });
})();
