import { sketchbookStorage } from './sketchbook-storage.js';

const account = document.querySelector('.account');
const accountToggle = account.querySelector('.account-toggle');
const accountPanel = document.querySelector('#account-panel');
const search = document.querySelector('#topic-search');
const topicGrid = document.querySelector('.topic-grid');
const topics = [...topicGrid.querySelectorAll('button')];

function setMenu(open) {
  accountPanel.hidden = !open;
  accountToggle.setAttribute('aria-expanded', String(open));
}

accountToggle.addEventListener('click', () => setMenu(accountPanel.hidden));
document.addEventListener('click', event => {
  if (!account.contains(event.target) || event.target.closest('#account-panel a')) setMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !accountPanel.hidden) {
    setMenu(false);
    accountToggle.focus();
  }
});

const sketchbook = document.querySelector('#sketchbook');
const firstSpread = sketchbook.querySelector('.sketchbook-pages');
const spreadTemplate = firstSpread.cloneNode(true);
const titleField = document.querySelector('#book-title');
const bookUrl = new URL(window.location.href);
const requestedBook = bookUrl.searchParams.get('book');
const editorOnly = bookUrl.searchParams.get('editor') === '1' && window.parent !== window;
const savedBook = (editorOnly ? sketchbookStorage.list() : sketchbookStorage.read()).find(book => book.id === requestedBook);
let currentBook = savedBook ?? sketchbookStorage.create(titleField.value);
const selectedIdeas = new Map(currentBook.ideas.map(idea => [idea.key ?? idea.title.toLowerCase(), idea]));
titleField.value = currentBook.title;
if (editorOnly) {
  document.body.classList.add('pinimage-embedded-editor', 'has-open-sketchbook');
  if (bookUrl.searchParams.get('view') === 'collection') {
    document.body.classList.add('collection-popup-editor');
  }
  if (savedBook && !sketchbookStorage.read().some(book => book.id === savedBook.id)) {
    sketchbookStorage.save(savedBook);
  }
}

function placeSavedImage(imageId, page, x, y, size, focusResize = false) {
  const pageIndex = [...sketchbook.querySelectorAll('.left-notes, .right-notes')].indexOf(page);
  if (pageIndex < 0) return;
  const bounds = page.getBoundingClientRect();
  if (!bounds.width || !bounds.height || !size.width || !size.height) return;

  const ratio = size.width / size.height;
  const width = Math.min(size.width, bounds.width, bounds.height * ratio);
  const height = width / ratio;
  const fraction = (offset, space) => space > 0 ? Math.max(0, Math.min(1, offset / space)) : 0;
  const images = sketchbookStorage.placeImage(currentBook.id, imageId, {
    page: pageIndex,
    x: fraction(x - bounds.left, bounds.width - width),
    y: fraction(y - bounds.top, bounds.height - height),
    width: width / bounds.width,
    ratio,
  });
  if (!images) return;
  currentBook.images = images;
  paginateSketchbook();
  showSpread(Math.floor(pageIndex / 2));
  const image = sketchbook.querySelector('[data-image-id="' + CSS.escape(imageId) + '"]');
  const focusTarget = focusResize ? image?.parentElement.querySelector('.sketchbook-image-resize') : image;
  focusTarget?.focus({ preventScroll: true });
}

function sizeImageTile(tile, width, height) {
  tile.style.width = width + 'px';
  tile.style.setProperty('--image-height', height + 'px');
}

function imagePreview(tile, bounds) {
  const preview = tile.cloneNode(true);
  preview.classList.remove('is-positioned');
  preview.classList.add('sketchbook-image-drag-preview');
  preview.inert = true;
  sizeImageTile(preview, bounds.width, bounds.height);
  preview.style.left = bounds.left + 'px';
  preview.style.top = bounds.top + 'px';
  document.body.append(preview);
  return preview;
}

function imageResizeHandle(tile, image) {
  const handle = document.createElement('button');
  handle.type = 'button';
  handle.className = 'sketchbook-image-resize';
  handle.textContent = '↘';
  const label = 'Resize ' + (image.title || 'saved image');
  handle.setAttribute('aria-label', label);
  handle.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowRight ArrowDown ArrowLeft');
  handle.title = label;
  let resize;

  function dimensions(page, bounds, width) {
    const outer = page.getBoundingClientRect();
    const ratio = bounds.width / bounds.height;
    const max = Math.min(outer.right - bounds.left, (outer.bottom - bounds.top) * ratio);
    if (max <= 0) return bounds;
    const clamped = Math.max(Math.min(48, max), Math.min(max, width));
    return { width: clamped, height: clamped / ratio };
  }

  function clearResize() {
    if (!resize) return;
    resize.preview.remove();
    tile.classList.remove('is-resizing');
    resize = undefined;
  }

  function resizeAt(event) {
    const { bounds, page, startX, startY } = resize;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    const scale = 1 + (dx * bounds.width + dy * bounds.height) / (bounds.width ** 2 + bounds.height ** 2);
    return dimensions(page, bounds, bounds.width * scale);
  }

  handle.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || imageDrag) return;
    event.preventDefault();
    const bounds = tile.getBoundingClientRect();
    resize = {
      pointerId: event.pointerId, bookId: currentBook.id,
      page: tile.closest('.left-notes, .right-notes'), bounds,
      startX: event.clientX, startY: event.clientY,
      preview: imagePreview(tile, bounds),
    };
    tile.classList.add('is-resizing');
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener('pointermove', event => {
    if (resize?.pointerId !== event.pointerId) return;
    const size = resizeAt(event);
    sizeImageTile(resize.preview, size.width, size.height);
  });
  handle.addEventListener('pointerup', event => {
    if (resize?.pointerId !== event.pointerId) return;
    const { page, bounds, bookId } = resize;
    const size = resizeAt(event);
    clearResize();
    if (bookId === currentBook.id && Math.abs(size.width - bounds.width) >= 1) {
      placeSavedImage(image.id, page, bounds.left, bounds.top, size, true);
    }
  });
  handle.addEventListener('lostpointercapture', clearResize);
  handle.addEventListener('keydown', event => {
    if (!['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].includes(event.key)) return;
    event.preventDefault();
    const page = tile.closest('.left-notes, .right-notes');
    const bounds = tile.getBoundingClientRect();
    const step = event.key === 'ArrowUp' || event.key === 'ArrowRight' ? 12 : -12;
    const size = dimensions(page, bounds, bounds.width + step);
    if (Math.abs(size.width - bounds.width) >= 1) {
      placeSavedImage(image.id, page, bounds.left, bounds.top, size, true);
    }
  });
  return handle;
}

let imageDrag;
let blockedImageClick;

function clearImageDrag() {
  if (!imageDrag) return;
  clearTimeout(imageDrag.turnTimer);
  imageDrag.preview?.remove();
  imageDrag = undefined;
}

function turnAtDragEdge(drag) {
  const visibleSpread = sketchbook.querySelector('.sketchbook-pages:not([hidden])');
  if (!visibleSpread) return;
  const bounds = visibleSpread.getBoundingClientRect();
  const direction = drag.clientY < bounds.top || drag.clientY > bounds.bottom
    ? 0
    : drag.clientX < bounds.left ? -1 : drag.clientX > bounds.right ? 1 : 0;
  if (direction !== drag.direction) {
    clearTimeout(drag.turnTimer);
    drag.turnTimer = undefined;
    drag.direction = direction;
  }
  if (!direction || drag.turnTimer !== undefined || (direction > 0 ? next.disabled : back.disabled)) return;

  drag.turnTimer = setTimeout(() => {
    drag.turnTimer = undefined;
    if (imageDrag !== drag) return;
    showSpread(activeSpread + direction);
    turnAtDragEdge(drag);
  }, 550);
}

window.addEventListener('pointermove', event => {
  const drag = imageDrag;
  if (drag?.pointerId !== event.pointerId) return;
  if (!drag.preview) {
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 6) return;
    // Keep pointer capture on the editor when the source page is hidden.
    sketchbook.setPointerCapture(event.pointerId);
    drag.preview = imagePreview(drag.tile, drag.tile.getBoundingClientRect());
    blockedImageClick = drag.link;
  }
  drag.clientX = event.clientX;
  drag.clientY = event.clientY;
  drag.preview.style.left = drag.clientX - drag.offsetX + 'px';
  drag.preview.style.top = drag.clientY - drag.offsetY + 'px';
  turnAtDragEdge(drag);
});

window.addEventListener('pointerup', event => {
  const drag = imageDrag;
  if (drag?.pointerId !== event.pointerId) return;
  clearImageDrag();
  if (!drag.preview || drag.bookId !== currentBook.id) return;

  const page = [...sketchbook.querySelectorAll('.sketchbook-pages:not([hidden]) :is(.left-notes, .right-notes):not([inert])')]
    .find(element => {
      const bounds = element.getBoundingClientRect();
      return event.clientX >= bounds.left && event.clientX <= bounds.right &&
        event.clientY >= bounds.top && event.clientY <= bounds.bottom;
    });
  if (page) placeSavedImage(drag.imageId, page, event.clientX - drag.offsetX, event.clientY - drag.offsetY, drag);
});

window.addEventListener('pointercancel', event => {
  if (imageDrag?.pointerId === event.pointerId) clearImageDrag();
});
sketchbook.addEventListener('lostpointercapture', event => {
  if (event.target === sketchbook && imageDrag?.pointerId === event.pointerId) clearImageDrag();
});
window.addEventListener('blur', clearImageDrag);

function enableImagePlacement(link, tile, image) {
  link.draggable = false;
  link.dataset.imageId = image.id;
  link.setAttribute('aria-keyshortcuts', 'Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown');

  link.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || imageDrag) return;
    blockedImageClick = undefined;
    const bounds = tile.getBoundingClientRect();
    imageDrag = {
      pointerId: event.pointerId, imageId: image.id, bookId: currentBook.id, link, tile,
      startX: event.clientX, startY: event.clientY,
      offsetX: event.clientX - bounds.left, offsetY: event.clientY - bounds.top,
      width: bounds.width, height: bounds.height,
    };
  });
  link.addEventListener('click', event => {
    if (!event.detail || blockedImageClick !== link) return;
    blockedImageClick = undefined;
    event.preventDefault();
  });
  link.addEventListener('keydown', event => {
    const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (!event.altKey || !Object.hasOwn(directions, event.key)) return;
    event.preventDefault();
    const [dx, dy] = directions[event.key];
    const bounds = tile.getBoundingClientRect();
    placeSavedImage(image.id, tile.closest('.left-notes, .right-notes'),
      bounds.left + dx * 12, bounds.top + dy * 12, bounds);
  });
}

function saveCurrentBook(options) {
  currentBook.title = titleField.value.trim() || 'Untitled Sketchbook';
  currentBook.ideas = [...selectedIdeas.values()];
  if (!sketchbookStorage.save(currentBook, options)) return false;
  if (bookUrl.searchParams.get('book') !== currentBook.id) {
    bookUrl.searchParams.set('book', currentBook.id);
    window.history.replaceState(null, '', bookUrl);
  }
  return true;
}

titleField.addEventListener('input', saveCurrentBook);

const uploadInput = document.querySelector('#sketchbook-upload-input');
const uploadTile = uploadInput.closest('.sketchbook-upload');
const uploadStatus = document.querySelector('.sketchbook-upload-status');

async function imageThumbnail(file) {
  if (!/^image\/(jpeg|png|webp|gif|avif)$/.test(file.type)) throw Error('Unsupported image');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { alpha: false });
    for (const edge of [480, 320, 240, 160]) {
      const scale = Math.min(1, edge / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const thumbnail = canvas.toDataURL('image/jpeg', 0.76);
      if (thumbnail.startsWith('data:image/jpeg;base64,') && thumbnail.length <= 96_000) return thumbnail;
    }
    throw Error('Could not prepare image thumbnail');
  } finally {
    URL.revokeObjectURL(url);
  }
}

let uploadPageOverride;
let uploadDestination;
const uploadPageSelector = '.left-notes, .right-notes';

sketchbook.addEventListener('click', event => {
  const button = event.target.closest('.sketchbook-upload-page');
  if (!button || uploadInput.disabled) return;
  uploadPageOverride = button.closest(uploadPageSelector);
  uploadInput.click();
  uploadPageOverride = undefined;
});

uploadInput.addEventListener('click', () => {
  const page = uploadPageOverride ?? uploadTile.closest(uploadPageSelector);
  const index = [...sketchbook.querySelectorAll(uploadPageSelector)].indexOf(page);
  uploadDestination = index >= 0 ? { book: currentBook, page: index } : undefined;
});

uploadInput.addEventListener('change', async () => {
  const destination = uploadDestination;
  uploadDestination = undefined;
  const files = [...uploadInput.files];
  uploadInput.value = '';
  if (!files.length || destination?.book !== currentBook) return;
  const { book, page } = destination;
  uploadInput.disabled = true;
  uploadStatus.hidden = false;
  uploadStatus.textContent = 'Preparing images…';
  const uploads = [];
  try {
    for (const file of files) {
      try {
        uploads.push({
          id: crypto.randomUUID(),
          title: file.name,
          thumbnail: await imageThumbnail(file),
          uploaded: true,
          uploadPage: page,
        });
      } catch (error) {
        console.error('Could not prepare upload.', error);
      }
    }
    if (book !== currentBook) return;
    if (!uploads.length) {
      uploadStatus.textContent = 'No images could be opened. Try JPEG, PNG, WebP, GIF, or AVIF.';
      return;
    }
    if (!sketchbookStorage.read().some(entry => entry.id === book.id)) saveCurrentBook();
    const { added, images } = sketchbookStorage.addUploads(book.id, uploads);
    if (!images) {
      uploadStatus.textContent = 'Could not save these images. Try a smaller selection or remove an existing image.';
      return;
    }
    book.images = images;
    paginateSketchbook();
    uploadStatus.textContent = added === files.length ? '' : 'Added ' + added + ' of ' + files.length + ' images.';
    uploadStatus.hidden = added === files.length;
  } finally {
    uploadInput.disabled = false;
  }
});

const collectionFrame = document.querySelector('.explore-collection');
const backToCollection = sketchbook.querySelector('.back-to-collection');
window.addEventListener('message', event => {
  if (event.source !== collectionFrame.contentWindow || event.origin !== (location.protocol === 'file:' ? 'null' : location.origin) ||
      event.data?.type !== 'pinwork:open-book') return;
  const book = sketchbookStorage.read().find(entry => entry.id === event.data.id);
  if (!book) return;

  currentBook = book;
  uploadStatus.hidden = true;
  sketchbookStorage.remember(book.id);
  titleField.value = book.title;
  selectedIdeas.clear();
  for (const idea of book.ideas) selectedIdeas.set(idea.key ?? idea.title.toLowerCase(), idea);
  for (const topic of topics) {
    if (!topic.disabled) topic.setAttribute('aria-pressed', String(selectedIdeas.has(topic.textContent.toLowerCase())));
  }
  activeSpread = 0;
  document.body.classList.add('has-open-sketchbook');
  if (status.textContent === chooseBookWarning) showStatus('');
  paginateSketchbook();
  sketchbook.classList.add('is-opening');
  titleField.focus({ preventScroll: true });
});

sketchbook.addEventListener('animationend', event => {
  if (event.animationName === 'sketchbook-cover-open' ||
      event.animationName === 'sketchbook-reveal') {
    sketchbook.classList.remove('is-opening');
  }
});

backToCollection.addEventListener('click', () => {
  document.body.classList.remove('has-open-sketchbook');
  sketchbook.classList.remove('is-opening');
  collectionFrame.focus({ preventScroll: true });
});
const noteParts = new WeakMap();
const ideaTitles = new WeakMap();
const noteExpansion = new WeakMap();

function isNoteExpanded(idea) {
  return noteExpansion.get(idea) ?? Boolean(idea.text.trim());
}
const pageTurns = sketchbook.querySelector('.sketchbook-turns');
const back = pageTurns.querySelector('.sketchbook-back');
const next = pageTurns.querySelector('.sketchbook-next');
const addPage = pageTurns.querySelector('.sketchbook-add-page');
const minimumSketchbookPages = 5;
let usablePageCount = minimumSketchbookPages;
let activeSpread = 0;

function showSpread(index) {
  const spreads = [...sketchbook.querySelectorAll('.sketchbook-pages')];
  activeSpread = Math.max(0, Math.min(index, spreads.length - 1));
  spreads.forEach((spread, index) => { spread.hidden = index !== activeSpread; });
  pageTurns.hidden = false;
  back.disabled = activeSpread === 0;
  next.disabled = activeSpread === spreads.length - 1;
  if (document.activeElement === back && back.disabled) next.focus();
  if (document.activeElement === next && next.disabled) addPage.focus();
}

back.addEventListener('click', () => showSpread(activeSpread - 1));
next.addEventListener('click', () => showSpread(activeSpread + 1));
addPage.addEventListener('click', () => {
  const startPage = usablePageCount;
  const key = 'custom:' + crypto.randomUUID();
  const idea = { key, title: 'Untitled idea', text: '', startPage };
  const previousCount = currentBook.minimumPages;
  currentBook.minimumPages = startPage + 1;
  selectedIdeas.set(key, idea);
  if (!saveCurrentBook({ pageCountChanged: true })) {
    currentBook.minimumPages = previousCount;
    selectedIdeas.delete(key);
    currentBook.ideas = [...selectedIdeas.values()];
    return;
  }
  paginateSketchbook({ idea, selectTitle: true });
});

function fittingNoteLength(note, text, height) {
  const probe = note.cloneNode(false);
  probe.classList.add('note-measure');
  probe.style.width = getComputedStyle(note).width;
  probe.style.height = Math.max(0, Math.floor(height)) + 'px';
  probe.setAttribute('aria-hidden', 'true');
  probe.tabIndex = -1;
  note.after(probe);

  const characters = Array.from(text);
  let low = 0;
  let high = characters.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    probe.value = characters.slice(0, middle).join('');
    if (probe.scrollHeight <= probe.clientHeight) low = middle;
    else high = middle - 1;
  }
  probe.remove();
  return characters.slice(0, low).join('').length;
}

function createIdeaTitle(idea) {
  const title = document.createElement('input');
  title.type = 'text';
  title.className = 'sketchbook-idea-title';
  title.value = idea.title;
  title.setAttribute('aria-label', 'Idea title');
  ideaTitles.set(title, idea);
  title.title = 'Press Enter to add an idea below';
  title.addEventListener('input', () => {
    const value = title.value.trim();
    if (!value) return;
    idea.key ??= idea.title.toLowerCase();
    if (idea.isDemo && value !== idea.title) {
      delete idea.isDemo;
      idea.afterImageCount = currentBook.images?.length ?? 0;
    }
    idea.title = value;
    for (const note of sketchbook.querySelectorAll('.sketchbook-idea-note')) {
      const part = noteParts.get(note);
      if (part?.idea === idea) {
        note.setAttribute('aria-label', (part.start ? 'More notes for ' : 'Note for ') + value);
      }
    }
    title.parentElement.querySelector('.restore-note')?.setAttribute('aria-label',
      (isNoteExpanded(idea) ? 'Fold note for ' : 'Expand note for ') + value);
    saveCurrentBook();
  });
  title.addEventListener('keydown', event => {
    if (event.isComposing || event.repeat) return;
    if ((event.key === 'Delete' || event.key === 'Backspace') &&
        !title.value.trim()) {
      event.preventDefault();
      const key = idea.key ?? idea.title.toLowerCase();
      selectedIdeas.delete(key);
      const tile = topics.find(topic => !topic.disabled && topic.textContent.toLowerCase() === key);
      tile?.setAttribute('aria-pressed', 'false');
      saveCurrentBook();
      paginateSketchbook();
      titleField.focus({ preventScroll: true });
      return;
    }
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (idea.isDemo) {
      delete idea.isDemo;
      idea.afterImageCount = currentBook.images?.length ?? 0;
    }
    const key = 'custom:' + crypto.randomUUID();
    const customIdea = { key, title: 'Untitled idea', text: '', afterImageCount: idea.afterImageCount ?? 0 };
    if (Number.isSafeInteger(idea.pinnedPage)) customIdea.pinnedPage = idea.pinnedPage;
    const entries = [...selectedIdeas];
    const index = entries.findIndex(([, entry]) => entry === idea);
    entries.splice(index + 1, 0, [key, customIdea]);
    selectedIdeas.clear();
    for (const [entryKey, entry] of entries) selectedIdeas.set(entryKey, entry);
    saveCurrentBook();
    paginateSketchbook({ idea: customIdea, selectTitle: true });
  });
  title.addEventListener('blur', () => {
    title.value = idea.title;
  });
  return title;
}

sketchbook.addEventListener('dblclick', event => {
  const target = event.target;
  if (!target.matches('.left-notes, .right-notes, .sketchbook-ideas')) return;

  const page = target.closest('.left-notes, .right-notes');
  const pages = [...sketchbook.querySelectorAll('.left-notes, .right-notes')];
  const startPage = pages.indexOf(page);
  if (startPage < 0 || startPage >= usablePageCount || page.inert) return;

  const key = 'custom:' + crypto.randomUUID();
  const idea = { key, title: 'Untitled idea', text: '', pinnedPage: startPage };
  selectedIdeas.set(key, idea);
  if (!saveCurrentBook()) {
    selectedIdeas.delete(key);
    currentBook.ideas = [...selectedIdeas.values()];
    return;
  }

  event.preventDefault();
  paginateSketchbook({ idea, selectTitle: true });
});

sketchbook.addEventListener('click', event => {
  const button = event.target.closest('.sketchbook-delete-page');
  if (!button || usablePageCount <= 1) return;
  const page = button.parentElement;
  const index = [...sketchbook.querySelectorAll('.left-notes, .right-notes')].indexOf(page);
  if (index < 0 || index >= usablePageCount ||
      !window.confirm('Delete page ' + (index + 1) + ' and its contents?')) return;

  const titles = new Set([...page.querySelectorAll('.sketchbook-idea-title')].map(title => ideaTitles.get(title)));
  const parts = new Map([...page.querySelectorAll('.sketchbook-idea-note')]
    .map(note => noteParts.get(note)).filter(Boolean).map(part => [part.idea, part]));
  const imageIds = new Set([...page.querySelectorAll('[data-image-id]')].map(tile => tile.dataset.imageId));
  const latest = sketchbookStorage.read().find(book => book.id === currentBook.id) ?? currentBook;
  const images = latest.images ?? [];
  const keptImages = images.filter(image => !imageIds.has(image.id)).map(image => {
    const updated = { ...image };
    if (image.placement?.page > index) {
      updated.placement = { ...image.placement, page: image.placement.page - 1 };
    }
    if (image.uploadPage > index) updated.uploadPage--;
    return updated;
  });

  const keptIdeas = [];
  for (const [key, idea] of selectedIdeas) {
    const part = parts.get(idea);
    if (titles.has(idea) && (!part || (part.start === 0 && part.end >= idea.text.length))) continue;
    const updated = { ...idea };
    if (part) updated.text = idea.text.slice(0, part.start) + idea.text.slice(part.end);
    if (updated.startPage > index) updated.startPage--;
    if (updated.pinnedPage > index) updated.pinnedPage--;
    if (updated.afterImageCount > 0) {
      updated.afterImageCount -= images.slice(0, updated.afterImageCount)
        .filter(image => imageIds.has(image.id)).length;
    }
    keptIdeas.push([key, updated]);
  }

  const updatedBook = {
    ...latest,
    minimumPages: usablePageCount - 1,
    ideas: keptIdeas.map(([, idea]) => idea),
    images: keptImages,
  };
  if (!sketchbookStorage.save(updatedBook, { pageCountChanged: true, imagesChanged: true })) return;
  currentBook = updatedBook;
  selectedIdeas.clear();
  for (const [key, idea] of keptIdeas) selectedIdeas.set(key, idea);
  for (const topic of topics) {
    if (!topic.disabled) topic.setAttribute('aria-pressed', String(selectedIdeas.has(topic.textContent.toLowerCase())));
  }
  paginateSketchbook();
  showSpread(Math.floor(index / 2));
  addPage.focus({ preventScroll: true });
});

function paginateSketchbook(edited, newIdea) {
  if (editorOnly && !sketchbook.offsetWidth) return;
  firstSpread.hidden = false;
  const spreads = [firstSpread];
  sketchbook.querySelectorAll('.sketchbook-pages + .sketchbook-pages').forEach(spread => spread.remove());
  const pages = [...firstSpread.querySelectorAll('.sketchbook-ideas')];
  pages.forEach((page, index) => {
    page.parentElement.querySelectorAll('.is-positioned').forEach(tile => tile.remove());
    page.replaceChildren();
    page.setAttribute('aria-label', 'Sketchbook page ' + (index + 1));
  });
  let pageIndex = 0;
  let caretField;
  let caretOffset;
  let destination;
  const pageIdeas = new Map();
  for (const idea of selectedIdeas.values()) {
    if (!Number.isSafeInteger(idea.pinnedPage) || idea.pinnedPage < 0) continue;
    const ideas = pageIdeas.get(idea.pinnedPage) ?? [];
    ideas.push(idea);
    pageIdeas.set(idea.pinnedPage, ideas);
  }
  const images = currentBook.images ?? [];
  const pageUploads = new Map();
  const gridImages = [];
  const lastImage = images.at(-1);
  const lastImagePlacement = lastImage?.placement;
  let galleryTileInUploads = false;
  for (const image of images) {
    if (image.placement) continue;
    if (!Number.isSafeInteger(image.uploadPage) || image.uploadPage < 0) {
      gridImages.push(image);
      continue;
    }
    const uploads = pageUploads.get(image.uploadPage) ?? [];
    uploads.push(image);
    pageUploads.set(image.uploadPage, uploads);
    if (image === lastImage) galleryTileInUploads = true;
  }
  const lastPinnedPage = Math.max(0, ...pageIdeas.keys(), ...pageUploads.keys());

  function ensurePage(index) {
    if (index < pages.length) return;
    const spread = spreadTemplate.cloneNode(true);
    spreads.at(-1).after(spread);
    spreads.push(spread);
    for (const page of spread.querySelectorAll('.sketchbook-ideas')) {
      pages.push(page);
      page.setAttribute('aria-label', 'Sketchbook page ' + pages.length);
    }
  }

  function placePageContents() {
    const index = pageIndex;
    const uploads = pageUploads.get(index);
    const ideas = pageIdeas.get(index);
    pageUploads.delete(index);
    pageIdeas.delete(index);
    if (uploads) {
      const tiles = uploads.map(createImageTile);
      if (uploads.at(-1) === lastImage) tiles.push(uploadTile);
      for (let i = 0; i < tiles.length; i += 2) placeImageRow(tiles.slice(i, i + 2));
    }
    for (const idea of ideas ?? []) placeIdea(idea);
  }

  function nextPage() {
    ensurePage(++pageIndex);
    placePageContents();
  }

  function placeFlowItem(item) {
    while (true) {
      const page = pages[pageIndex];
      page.append(item);
      if (page.children.length === 1 ||
          item.getBoundingClientRect().bottom <= page.getBoundingClientRect().bottom) return;
      item.remove();
      nextPage();
    }
  }

  function placeIdea(idea) {
    const expanded = isNoteExpanded(idea);
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'restore-note';
    toggle.textContent = expanded ? '−' : '⌄';
    toggle.setAttribute('aria-label', (expanded ? 'Fold note for ' : 'Expand note for ') + idea.title);
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.addEventListener('click', () => {
      noteExpansion.set(idea, !expanded);
      paginateSketchbook({ idea, caret: 0 });
    });
    const title = createIdeaTitle(idea);
    const heading = document.createElement('div');
    heading.className = 'sketchbook-idea-heading';
    heading.append(title, toggle);

    if (!expanded) {
      const item = document.createElement('li');
      item.append(heading);
      placeFlowItem(item);
      if (idea === newIdea) destination = Math.floor(pageIndex / 2);
      if (edited?.idea === idea) caretField = edited.selectTitle ? title : toggle;
      return;
    }
    let offset = 0;
    while (true) {
      const page = pages[pageIndex];
      const item = document.createElement('li');
      if (offset === 0) {
        item.append(heading);
      }
      const note = document.createElement('textarea');
      note.rows = 1;
      note.className = 'sketchbook-idea-note';
      note.setAttribute('aria-label', (offset ? 'More notes for ' : 'Note for ') + idea.title);
      item.append(note);
      page.append(item);

      const remaining = idea.text.slice(offset);
      note.value = remaining;
      const margin = parseFloat(getComputedStyle(note).marginBottom);
      const available = page.getBoundingClientRect().bottom - note.getBoundingClientRect().top - margin;
      const length = note.getBoundingClientRect().height <= available
        ? remaining.length
        : fittingNoteLength(note, remaining, available);
      if (page.children.length > 1 && (!length && remaining || available < parseFloat(getComputedStyle(note).minHeight))) {
        item.remove();
        nextPage();
        continue;
      }
      note.value = remaining.slice(0, length);
      noteParts.set(note, { idea, start: offset, end: offset + length });
      if (edited?.idea === idea && !edited.selectTitle && edited.caret >= offset && edited.caret <= offset + length) {
        caretField = note;
        caretOffset = edited.caret - offset;
      }
      if (offset === 0) {
        if (edited?.idea === idea && edited.selectTitle) caretField = item.querySelector('.sketchbook-idea-title');
        if (idea === newIdea) destination = Math.floor(pageIndex / 2);
      }
      offset += length;
      if (offset >= idea.text.length) break;
      nextPage();
    }
  }
  function createImageTile(image) {
    const link = document.createElement(image.uploaded ? 'div' : 'a');
    if (image.uploaded) {
      link.className = 'uploaded-thumbnail';
      link.tabIndex = 0;
    } else {
      link.href = image.source;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    const thumbnail = document.createElement('img');
    thumbnail.src = image.thumbnail;
    thumbnail.alt = image.title || 'Saved image';
    thumbnail.loading = 'lazy';
    link.append(thumbnail);
    const tile = document.createElement('div');
    tile.className = 'sketchbook-saved-image';
    thumbnail.draggable = false;
    enableImagePlacement(link, tile, image);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'sketchbook-image-delete';
    remove.textContent = '×';
    remove.setAttribute('aria-label', 'Remove image ' + image.title);
    remove.addEventListener('click', () => {
      const saved = sketchbookStorage.removeImage(currentBook.id, image.id);
      if (!saved) return;
      currentBook.images = saved.images;
      for (const idea of saved.ideas) {
        const currentIdea = selectedIdeas.get(idea.key ?? idea.title.toLowerCase());
        if (currentIdea) currentIdea.afterImageCount = idea.afterImageCount;
      }
      paginateSketchbook();
      titleField.focus({ preventScroll: true });
    });
    tile.append(link, remove, imageResizeHandle(tile, image));
    return tile;
  }

  function createImageRow(tiles) {
    const row = document.createElement('li');
    row.className = 'sketchbook-image-row';
    row.append(...tiles);
    return row;
  }

  function placeImageRow(tiles) {
    placeFlowItem(createImageRow(tiles));
  }

  let galleryPlaced = false;
  uploadTile.hidden = false;

  function placeImageGallery() {
    const tiles = gridImages.map(createImageTile);
    if (!lastImagePlacement && !galleryTileInUploads) tiles.push(uploadTile);
    for (let index = 0; index < tiles.length; index += 2) {
      placeImageRow(tiles.slice(index, index + 2));
    }
    galleryPlaced = true;
  }

  if (!images.length) placeImageGallery();
  placePageContents();

  let demoIdea;
  for (const idea of selectedIdeas.values()) {
    if (Number.isSafeInteger(idea.pinnedPage) && idea.pinnedPage >= 0) continue;
    if (idea.isDemo) {
      demoIdea = idea;
      continue;
    }
    if (Number.isSafeInteger(idea.startPage) && idea.startPage >= 0) {
      if (!galleryPlaced) placeImageGallery();
      if (demoIdea) {
        placeIdea(demoIdea);
        demoIdea = undefined;
      }
      while (pageIndex < idea.startPage) nextPage();
    } else if (!galleryPlaced && idea.afterImageCount > 0) {
      placeImageGallery();
    }
    placeIdea(idea);
  }
  if (!galleryPlaced) placeImageGallery();
  if (demoIdea) placeIdea(demoIdea);
  while (pageIndex < lastPinnedPage) nextPage();

  usablePageCount = Math.max(currentBook.minimumPages ?? minimumSketchbookPages, pageIndex + 1);
  for (const image of images) {
    if (!image.placement) continue;
    const { page, x, y, width, ratio } = image.placement;
    usablePageCount = Math.max(usablePageCount, page + 1);
    while (page >= pages.length) ensurePage(pages.length);
    const tile = createImageTile(image);
    tile.classList.add('is-positioned');
    tile.style.setProperty('--image-x', x * 100 + '%');
    tile.style.setProperty('--image-y', y * 100 + '%');
    const pageElement = pages[page].parentElement;
    if (Number.isFinite(width) && width > 0 && Number.isFinite(ratio) && ratio > 0) {
      const fittedWidth = Math.min(pageElement.clientWidth * Math.min(width, 1), pageElement.clientHeight * ratio);
      sizeImageTile(tile, fittedWidth, fittedWidth / ratio);
    }
    pageElement.append(tile);
  }

  if (lastImagePlacement) {
    const row = createImageRow([uploadTile]);
    // Start on the page containing the last saved image, even if it left the grid.
    let uploadPage = lastImagePlacement.page;
    while (true) {
      ensurePage(uploadPage);
      const page = pages[uploadPage];
      row.style.marginTop = '';
      const wasEmpty = !page.children.length;
      page.append(row);
      const positioned = [...page.parentElement.querySelectorAll('.is-positioned')];
      const bottom = Math.max(0, ...positioned.map(tile => tile.getBoundingClientRect().bottom));
      const gap = bottom - row.getBoundingClientRect().top;
      if (gap > 0) row.style.marginTop = gap + 'px';
      if (row.getBoundingClientRect().bottom <= page.getBoundingClientRect().bottom ||
          (wasEmpty && !positioned.length)) break;
      uploadPage++;
    }
    usablePageCount = Math.max(usablePageCount, uploadPage + 1);
  }

  while (pages.length < usablePageCount) ensurePage(pages.length);
  if (pages.length > usablePageCount) {
    const sparePage = pages[usablePageCount].parentElement;
    sparePage.inert = true;
    sparePage.style.visibility = 'hidden';
  }

  pages.forEach((page, index) => {
    const remove = page.parentElement.querySelector('.sketchbook-delete-page');
    remove.disabled = usablePageCount <= 1 || index >= usablePageCount;
    remove.setAttribute('aria-label', 'Delete page ' + (index + 1));
  });

  if (caretField) destination = spreads.indexOf(caretField.closest('.sketchbook-pages'));
  showSpread(destination ?? activeSpread);
  if (caretField) {
    caretField.focus();
    if (edited?.selectTitle) caretField.select();
    else caretField.setSelectionRange?.(caretOffset, caretOffset);
  }
}

function editNote(event) {
  const part = noteParts.get(event.target);
  if (!part || event.isComposing) return;
  const { idea, start, end } = part;
  idea.text = idea.text.slice(0, start) + event.target.value + idea.text.slice(end);
  saveCurrentBook();
  paginateSketchbook({ idea, caret: start + event.target.selectionStart });
}

sketchbook.addEventListener('keydown', event => {
  const part = noteParts.get(event.target);
  if (event.key !== 'Backspace' || event.isComposing || !part ||
      part.idea.text !== '' || event.target.value !== '' || event.target.selectionStart !== 0) return;
  event.preventDefault();
  noteExpansion.set(part.idea, false);
  paginateSketchbook({ idea: part.idea, caret: 0 });
});
sketchbook.addEventListener('input', editNote);
sketchbook.addEventListener('compositionend', editNote);
window.addEventListener('resize', () => paginateSketchbook());
document.fonts.ready.then(() => paginateSketchbook());
if (editorOnly) {
  function refreshEmbeddedImages() {
    if (!sketchbook.offsetWidth) return;
    const latest = sketchbookStorage.read().find(book => book.id === currentBook.id);
    if (!latest || JSON.stringify(latest.images) === JSON.stringify(currentBook.images)) return;
    currentBook.images = latest.images;
    paginateSketchbook();
  }

  window.addEventListener('storage', event => {
    if (sketchbookStorage.isStorageEvent(event)) refreshEmbeddedImages();
  });
  window.addEventListener('message', event => {
    const origin = location.protocol === 'file:' ? 'null' : location.origin;
    if (event.source === window.parent && event.origin === origin &&
        event.data?.type === 'pinwork:refresh-editor') refreshEmbeddedImages();
  });
}

topics.forEach(topic => {
  topic.addEventListener('click', () => {
    if (!document.body.classList.contains('has-open-sketchbook')) {
      showStatus(chooseBookWarning);
      return;
    }
    const title = topic.textContent;
    const key = title.toLowerCase();
    const selected = selectedIdeas.has(key);
    if (selected) selectedIdeas.delete(key);
    else {
      const latest = sketchbookStorage.read().find(book => book.id === currentBook.id);
      currentBook.images = latest?.images ?? currentBook.images ?? [];
      const demo = [...selectedIdeas.entries()].find(([, idea]) => idea.isDemo);
      if (demo) selectedIdeas.delete(demo[0]);
      selectedIdeas.set(key, { key, title, text: '', afterImageCount: currentBook.images.length });
      if (demo) selectedIdeas.set(...demo);
    }
    saveCurrentBook();
    paginateSketchbook(undefined, selected ? undefined : selectedIdeas.get(key));
    topic.setAttribute('aria-pressed', String(!selected));
  });
});

const proxy = 'https://replicateproxy-tc5vweqxmq-uc.a.run.app/create_n_get';
const model = 'meta/meta-llama-3-8b-instruct:5a6809ca6288247d06daf6365557e5e429063f32a21146b2a807c682652136b8';
const submit = search.form.querySelector('button[type="submit"]');
const status = document.querySelector('.generation-status');
const chooseBookWarning = 'Choose a sketchbook before saving an idea.';

function showStatus(message) {
  status.textContent = message;
  status.classList.toggle('is-warning', message === chooseBookWarning);
  status.hidden = !message;
}

async function requestIdeas(theme) {
  const prompt = [
    `Theme: ${theme}`,
    'List exactly 12 distinct visual ideas for a poster about this theme.',
    'Use objects, materials, symbols, or gestures.',
    'Use 1 to 3 words per line. Output only the 12 lines, with no numbering or introduction.',
  ].join('\n');

  const response = await fetch(proxy, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ version: model, input: { prompt, max_tokens: 220, temperature: 0.8 } }),
    signal: AbortSignal.timeout(60_000),
  });
  const data = await response.json();
  if (!response.ok || data.error) throw new Error(data.error || `API returned HTTP ${response.status}.`);

  const output = Array.isArray(data.output) ? data.output.join('') : data.output;
  const seen = new Set();
  const ideas = (typeof output === 'string' ? output : '').split(/\n+/)
    .map(line => line.replace(/^\s*(?:[-*•]\s*|\d+[.)]\s*)/, '').replace(/[.!?;:,"']+$/g, '').trim())
    .filter(line => {
      const key = line.toLowerCase();
      if (!line || line.split(/\s+/).length > 5 || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, topics.length);
  if (ideas.length !== topics.length) {
    throw new Error(`The model returned ${ideas.length} usable ideas. Try again for all ${topics.length} tiles.`);
  }
  return ideas;
}

search.form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  const theme = search.value.trim();
  if (!theme) {
    showStatus('Enter a poster theme first.');
    return;
  }

  submit.disabled = true;
  topicGrid.setAttribute('aria-busy', 'true');
  showStatus('Generating poster ideas…');
  try {
    const ideas = await requestIdeas(theme);
    topics.forEach((topic, index) => {
      topic.textContent = ideas[index];
      topic.disabled = false;
      topic.setAttribute('aria-pressed', String(selectedIdeas.has(ideas[index].toLowerCase())));
    });
    showStatus('12 ideas generated.');
  } catch (error) {
    console.error(error);
    showStatus(error.message.startsWith('The model returned') ? error.message : 'Could not reach the idea generator. Try again.');
  } finally {
    submit.disabled = false;
    topicGrid.removeAttribute('aria-busy');
  }
});
