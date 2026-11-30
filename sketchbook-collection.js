import { sketchbookStorage } from './sketchbook-storage.js';

const isEmbedded = document.documentElement.classList.contains('collection-embedded');
const grid = document.querySelector('.notebook-grid');
const addCard = grid.querySelector('.add-book-card');
const template = document.querySelector('#notebook-template');
const search = document.querySelector('.collection-search');
const status = document.querySelector('.collection-status');
const notebookWindow = document.querySelector('.notebook-window');
const notebookEditor = notebookWindow.querySelector('.notebook-window-editor');

const shareButton = document.querySelector('#share-sketchbook');
const sharePanel = document.querySelector('.notebook-share-link');
const shareField = sharePanel.querySelector('input');
const shareStatus = sharePanel.querySelector('.notebook-share-status');
let sharedBookId;

shareButton.addEventListener('click', async () => {
  const book = sketchbookStorage.read().find(entry => entry.id === sharedBookId);
  if (!book) return;

  const snapshot = {
    title: book.title,
    ideas: book.ideas.map(({ title, text }) => ({ title, text })),
    images: (book.images ?? []).map(({ title, thumbnail, source, credit, license, licenseUrl }) =>
      ({ title, thumbnail, source, credit, license, licenseUrl })),
  };
  const url = new URL('./sketchbook-share.html', location.href);
  url.hash = new URLSearchParams({ book: JSON.stringify(snapshot) }).toString();
  sharePanel.hidden = false;
  shareField.hidden = url.href.length > 16000;
  if (shareField.hidden) {
    shareStatus.textContent = 'This sketchbook is too large for a share link.';
    return;
  }

  shareField.value = url.href;
  if (location.protocol === 'file:') {
    shareField.focus();
    shareField.select();
    shareStatus.textContent = 'Local preview link. Create a new link from the published site to share it.';
    return;
  }
  try {
    await navigator.clipboard.writeText(url.href);
    if (shareField.value === url.href) shareStatus.textContent = 'Link copied. Anyone with it can view this snapshot.';
  } catch {
    if (shareField.value !== url.href) return;
    shareField.focus();
    shareField.select();
    shareStatus.textContent = 'Copy the selected link to share this snapshot.';
  }
});

function showNotebook(book, onClose) {
  const saved = sketchbookStorage.read().find(entry => entry.id === book.id) ?? book;
  const url = new URL('./explore.html', location.href);
  url.searchParams.set('editor', '1');
  url.searchParams.set('view', 'collection');
  url.searchParams.set('book', saved.id);
  sketchbookStorage.remember(saved.id);
  sharedBookId = saved.id;
  sharePanel.hidden = true;
  shareField.value = '';
  shareStatus.textContent = '';
  notebookWindow.setAttribute('aria-label', saved.title);
  notebookEditor.src = url.href;
  notebookWindow.addEventListener('close', () => {
    notebookEditor.removeAttribute('src');
    sharedBookId = undefined;
    shareField.value = '';
    onClose(sketchbookStorage.read().find(entry => entry.id === saved.id));
  }, { once: true });
  notebookWindow.showModal();
}

function filterBooks() {
  const query = search.value.trim().toLowerCase();
  let matches = 0;
  for (const book of grid.children) {
    if (book === addCard) continue;
    book.hidden = !book.querySelector('.cover-name').value.toLowerCase().includes(query);
    if (!book.hidden) matches++;
  }
  status.hidden = matches > 0;
}

function addBook(book, { alternatePencil = false } = {}) {
  let title = book.title;
  const card = template.content.firstElementChild.cloneNode(true);
  const name = card.querySelector('.cover-name');
  const edit = card.querySelector('.cover-edit');
  name.value = title;
  const open = card.querySelector('.cover-action');
  open.setAttribute('aria-label', 'Open ' + title);
  const remove = card.querySelector('.cover-delete');
  remove.setAttribute('aria-label', 'Delete ' + title);
  remove.addEventListener('click', () => {
    const latest = sketchbookStorage.read().find(entry => entry.id === book.id) ?? book;
    if (!window.confirm('Delete "' + latest.title + '" and its saved ideas and notes?')) return;
    if (!sketchbookStorage.remove(book.id)) return;
    card.remove();
    filterBooks();
    addCard.querySelector('button').focus();
  });
  open.addEventListener('click', () => {
    const exists = sketchbookStorage.read().some(entry => entry.id === book.id);
    if (!exists && !sketchbookStorage.save(book)) return;
    if (isEmbedded) {
      const targetOrigin = location.protocol === 'file:' ? '*' : location.origin;
      window.parent.postMessage({ type: 'pinwork:open-book', id: book.id }, targetOrigin);
    } else {
      showNotebook(book, saved => {
        if (!saved) return;
        Object.assign(book, saved);
        name.value = saved.title;
        syncNameLabels();
      });
    }
  });
  edit.setAttribute('aria-label', 'Rename ' + title);
  if (alternatePencil) edit.querySelector('img').src = './assets/collection/Pencil1.svg';

  name.addEventListener('focus', () => { title = name.value; });
  function saveName() {
    book.title = name.value.trim() || title;
    const latest = sketchbookStorage.read().find(entry => entry.id === book.id);
    if (latest) book.ideas = latest.ideas;
    sketchbookStorage.save(book);
  }
  name.addEventListener('input', saveName);
  function syncNameLabels() {
    edit.setAttribute('aria-label', 'Rename ' + name.value);
    open.setAttribute('aria-label', 'Open ' + name.value);
    remove.setAttribute('aria-label', 'Delete ' + name.value);
    filterBooks();
  }
  name.addEventListener('blur', () => {
    name.value = name.value.trim() || title;
    syncNameLabels();
  });
  name.addEventListener('keydown', event => {
    if (event.key !== 'Escape' && event.key !== 'Enter') return;
    event.preventDefault();
    if (event.key === 'Escape') {
      name.value = title;
      saveName();
    }
    name.blur();
  });
  edit.addEventListener('click', () => {
    name.focus();
    name.select();
  });

  grid.insertBefore(card, addCard);
  return card;
}

for (const book of sketchbookStorage.list()) {
  addBook(book, { alternatePencil: book.id === 'greek-mythology' });
}
addCard.querySelector('button').addEventListener('click', () => {
  search.value = '';
  const book = sketchbookStorage.create();
  sketchbookStorage.save(book);
  const newBook = addBook(book);
  filterBooks();
  newBook.querySelector('.cover-edit').click();
});
search.addEventListener('input', filterBooks);

if (isEmbedded) {
  window.addEventListener('storage', event => {
    if (sketchbookStorage.isStorageEvent(event)) window.location.reload();
  });
}
