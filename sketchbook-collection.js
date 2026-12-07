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
let sharedBookId;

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

function geometricCover(seed) {
  const svgNamespace = 'http://www.w3.org/2000/svg';
  function element(tag, attributes) {
    const node = document.createElementNS(svgNamespace, tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    return node;
  }

  // A saved seed reproduces the same shapes on every device.
  let state = seed;
  function random(min, max) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return min + (state / 2 ** 32) * (max - min);
  }

  const svg = element('svg', {
    viewBox: '0 0 272 419',
    'aria-hidden': 'true',
    fill: 'none',
    stroke: '#000',
    'stroke-linejoin': 'round',
  });
  const count = Math.floor(random(6, 11));

  for (let i = 0; i < count; i++) {
    const x = random(35, 237);
    const y = random(35, 384);
    const radius = random(14, 67);
    const distortion = random(0.55, 1.45);
    const transform = 'translate(' + x + ' ' + y + ') rotate(' + random(-180, 180) +
      ') skewX(' + random(-25, 25) + ')';
    const attributes = { transform, 'stroke-width': random(1, 3.2) };
    const shape = Math.floor(random(0, 3));
    if (shape === 0) {
      svg.append(element('ellipse', { ...attributes, rx: radius, ry: radius * distortion }));
    } else if (shape === 1) {
      svg.append(element('rect', {
        ...attributes, x: -radius, y: -radius * distortion, width: 2 * radius,
        height: 2 * radius * distortion, rx: random(0, 12),
      }));
    } else {
      const sides = Math.floor(random(3, 8));
      const points = Array.from({ length: sides }, (_, index) => {
        const angle = index * 2 * Math.PI / sides;
        const length = radius * random(0.65, 1.25);
        return [Math.cos(angle) * length, Math.sin(angle) * length * distortion].join(',');
      });
      svg.append(element('polygon', { ...attributes, points: points.join(' ') }));
    }
  }
  return svg;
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
