const form = document.querySelector('#request');
const review = document.querySelector('#review');
const paymentButton = document.querySelector('#open-payment');
const payment = document.querySelector('#payment');
paymentButton.addEventListener('click', () => payment.showModal());

form.addEventListener('submit', (event) => {
  event.preventDefault();
  review.replaceChildren();
  for (const [name, label] of [['nome', 'Nome'], ['telefone', 'Telefone'], ['email', 'E-mail']]) {
    const term = document.createElement('dt');
    const value = document.createElement('dd');
    term.textContent = label;
    value.textContent = form.elements[name].value.trim();
    review.append(term, value);
  }
  review.hidden = false;
  paymentButton.hidden = false;
});
form.addEventListener('input', () => {
  review.hidden = true;
  paymentButton.hidden = true;
});
