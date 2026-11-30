const account = document.querySelector('.account');
const accountToggle = account.querySelector('.account-toggle');
const accountPanel = document.querySelector('#account-panel');
const searchForm = document.querySelector('.search');
const searchInput = document.querySelector('#pin-search');
const searchStatus = document.querySelector('.search-status');
const stacks = document.querySelector('#stacks');
const pinDialog = document.querySelector('.pin-dialog');
const searchableText = document.querySelector('.stack-copy').textContent.toLowerCase();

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
  searchInput.value = '';
  filterStack();
  setAccountOpen(false);
  window.scrollTo(0, 0);
});
function filterStack() {
  const query = searchInput.value.trim().toLowerCase();
  const matches = !query || query.split(/\s+/).every(term => searchableText.includes(term));
  stacks.hidden = !matches;
  searchStatus.textContent = matches ? '' : 'No stacks match your search.';
  searchStatus.hidden = matches;
}

searchForm.addEventListener('submit', event => {
  event.preventDefault();
  filterStack();
});
searchInput.addEventListener('input', filterStack);

document.querySelectorAll('[data-open-pin]').forEach(button => {
  button.addEventListener('click', () => pinDialog.showModal());
});
