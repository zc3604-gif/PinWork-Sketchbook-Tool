const account = document.querySelector('.account');
const accountToggle = account.querySelector('.account-toggle');
const accountPanel = document.querySelector('#account-panel');
const pinDialog = document.querySelector('.pin-dialog');

function setAccountOpen(open) {
  accountPanel.hidden = !open;
  accountToggle.setAttribute('aria-expanded', String(open));
}

accountToggle.addEventListener('click', () => setAccountOpen(accountPanel.hidden));
document.addEventListener('click', event => {
  if (!account.contains(event.target)) setAccountOpen(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !accountPanel.hidden) {
    setAccountOpen(false);
    accountToggle.focus();
  }
});

document.querySelector('#go-home').addEventListener('click', () => {
  setAccountOpen(false);
  window.scrollTo(0, 0);
});
document.querySelectorAll('[data-open-pin]').forEach(button => {
  button.addEventListener('click', () => pinDialog.showModal());
});
