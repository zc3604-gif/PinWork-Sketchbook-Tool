import { loadCommunityStore } from './community-posts.js';
import { geometricCover } from './sketchbook-cover.js';
import { renderSnapshot } from './sketchbook-share.js';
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
const postButton = document.querySelector('#post-sketchbook');
const postStatus = document.querySelector('.notebook-post-status');
let sharedBookId;

postButton.addEventListener('click', async () => {
  const id = sharedBookId;
  const snapshot = notebookSnapshot();
  if (!snapshot) return;

  postButton.disabled = true;
  postStatus.hidden = false;
  postStatus.textContent = '';
  try {
    const store = await loadCommunityStore();
    const user = await store.user();
    if (!notebookWindow.open || sharedBookId !== id) return;
    if (!user) {
      postStatus.textContent = 'Sign in from Home to post a sketchbook.';
      return;
    }
    if (!window.confirm('Post "' + snapshot.title + '" to Community? Anyone can view your display name, the title, ideas, notes, and saved search images. Personal uploads stay private.')) {
      postStatus.hidden = true;
      return;
    }
    const book = sketchbookStorage.read().find(entry => entry.id === id);
    if (!book) return;
    postStatus.textContent = 'Posting sketchbook…';
    await store.publish(snapshot, book.coverSeed);
    if (notebookWindow.open && sharedBookId === id) location.href = './community.html?posted=1';
  } catch (error) {
    console.error('Could not post sketchbook.', error);
    if (sharedBookId === id) postStatus.textContent = 'Could not post this sketchbook. Try again later.';
  } finally {
    postButton.disabled = false;
  }
});

function notebookSnapshot(includeUploads = false) {
  const book = sketchbookStorage.read().find(entry => entry.id === sharedBookId);
  if (!book) return null;
  return {
    title: book.title,
    ideas: book.ideas.map(({ title, text }) => ({ title, text })),
    images: (book.images ?? []).filter(image => includeUploads || !image.uploaded)
      .map(({ title, thumbnail, source, credit, license, licenseUrl, uploaded }) =>
        ({ title, thumbnail, source, credit, license, licenseUrl, uploaded })),
  };
}

document.querySelector('#export-sketchbook').addEventListener('click', () => {
  const snapshot = notebookSnapshot(true);
  if (!snapshot) return;
  const preview = window.open('', '_blank');
  if (!preview) {
    window.alert('Allow pop-ups for PinWork, then try Export again.');
    return;
  }
  const doc = preview.document;
  doc.title = snapshot.title;
  doc.documentElement.lang = 'en';
  const referrer = doc.createElement('meta');
  referrer.name = 'referrer';
  referrer.content = 'no-referrer';
  const styles = doc.createElement('style');
  styles.textContent = `
    body { max-width: 840px; margin: 32px auto; padding: 0 24px; font: 16px/1.5 system-ui, sans-serif; overflow-wrap: anywhere; }
    p { white-space: pre-wrap; }
    a { color: inherit; }
    .shared-images { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; list-style: none; padding: 0; }
    .shared-images li { break-inside: avoid; }
    .shared-images img { display: block; width: 100%; height: 200px; object-fit: contain; }
    @media print { button { display: none; } body { margin: 0; padding: 0; } }
  `;
  doc.head.append(referrer, styles);
  doc.body.innerHTML = `
    <button type="button">Print / Save as PDF</button>
    <main>
      <h1></h1>
      <ul class="shared-ideas" aria-label="Saved ideas"></ul>
      <ul class="shared-images" aria-label="Saved images"></ul>
    </main>
  `;
  renderSnapshot(snapshot, doc);
  doc.querySelector('button').addEventListener('click', () => preview.print());
  preview.opener = null;
});

shareButton.addEventListener('click', async () => {
  const snapshot = notebookSnapshot();
  if (!snapshot) return;
  const bookId = sharedBookId;
  const url = new URL('./sketchbook-share.html', location.href);
  sharePanel.hidden = false;
  shareField.hidden = true;
  shareField.value = '';
  shareStatus.textContent = 'Creating share link…';
  shareButton.disabled = true;
  try {
    const { auth, db } = await import('./firebase.js');
    await auth.authStateReady();
    const user = auth.currentUser;
    if (user) {
      const { addDoc, collection } = await import('https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js');
      const shared = await addDoc(collection(db, 'sharedSketchbooks'), {
        ownerId: user.uid,
        book: JSON.parse(JSON.stringify(snapshot)),
      });
      url.searchParams.set('id', shared.id);
    } else {
      url.hash = new URLSearchParams({ book: JSON.stringify(snapshot) }).toString();
    }
  } catch (error) {
    if (error.code !== 'permission-denied') {
      console.error('Could not create sketchbook link.', error);
      if (sharedBookId === bookId) shareStatus.textContent = 'Could not create a share link. Try again.';
      return;
    }
    url.hash = new URLSearchParams({ book: JSON.stringify(snapshot) }).toString();
  } finally {
    shareButton.disabled = false;
  }
  if (!notebookWindow.open || sharedBookId !== bookId) return;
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
  postStatus.hidden = true;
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
  const cover = card.querySelector('.cover-front');
  const coverButton = card.querySelector('.cover-design');

  function showCover(seed) {
    cover.replaceChildren(geometricCover(seed));
    card.classList.add('has-cover-design');
    coverButton.lastChild.nodeValue = ' Shuffle Cover';
  }

  if (Number.isInteger(book.coverSeed)) showCover(book.coverSeed);
  if (isEmbedded) {
    coverButton.disabled = false;
    coverButton.addEventListener('click', () => {
      const seed = Math.floor(Math.random() * 2 ** 32);
      if (sketchbookStorage.setCover(book.id, seed)) showCover(seed);
    });
  }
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
