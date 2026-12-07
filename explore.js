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

let draggedImageId;

function moveSavedImage(imageId, targetId) {
  const images = sketchbookStorage.moveImage(currentBook.id, imageId, targetId);
  if (!images) return;
  currentBook.images = images;
  paginateSketchbook();
  const moved = sketchbook.querySelector('[data-image-id="' + CSS.escape(imageId) + '"]');
  if (!moved) return;
  const spread = moved.closest('.sketchbook-pages');
  showSpread([...sketchbook.querySelectorAll('.sketchbook-pages')].indexOf(spread));
  moved.focus({ preventScroll: true });
}

function saveCurrentBook() {
  currentBook.title = titleField.value.trim() || 'Untitled Sketchbook';
  currentBook.ideas = [...selectedIdeas.values()];
  if (!sketchbookStorage.save(currentBook)) return;
  if (bookUrl.searchParams.get('book') !== currentBook.id) {
    bookUrl.searchParams.set('book', currentBook.id);
    window.history.replaceState(null, '', bookUrl);
  }
}

titleField.addEventListener('input', saveCurrentBook);

const collectionFrame = document.querySelector('.explore-collection');
const backToCollection = sketchbook.querySelector('.back-to-collection');
window.addEventListener('message', event => {
  if (event.source !== collectionFrame.contentWindow || event.origin !== (location.protocol === 'file:' ? 'null' : location.origin) ||
      event.data?.type !== 'pinwork:open-book') return;
  const book = sketchbookStorage.read().find(entry => entry.id === event.data.id);
  if (!book) return;

  currentBook = book;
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
const noteExpansion = new WeakMap();

function isNoteExpanded(idea) {
  return noteExpansion.get(idea) ?? Boolean(idea.text.trim());
}
const pageTurns = sketchbook.querySelector('.sketchbook-turns');
const back = pageTurns.querySelector('.sketchbook-back');
const next = pageTurns.querySelector('.sketchbook-next');
let activeSpread = 0;

function showSpread(index) {
  const spreads = [...sketchbook.querySelectorAll('.sketchbook-pages')];
  activeSpread = Math.max(0, Math.min(index, spreads.length - 1));
  spreads.forEach((spread, index) => { spread.hidden = index !== activeSpread; });
  pageTurns.hidden = spreads.length === 1;
  back.disabled = activeSpread === 0;
  next.disabled = activeSpread === spreads.length - 1;
  if (document.activeElement === back && back.disabled) next.focus();
  if (document.activeElement === next && next.disabled) back.focus();
}

back.addEventListener('click', () => showSpread(activeSpread - 1));
next.addEventListener('click', () => showSpread(activeSpread + 1));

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

function paginateSketchbook(edited, newIdea) {
  if (editorOnly && !sketchbook.offsetWidth) return;
  firstSpread.hidden = false;
  const spreads = [firstSpread];
  sketchbook.querySelectorAll('.sketchbook-pages + .sketchbook-pages').forEach(spread => spread.remove());
  const pages = [...firstSpread.querySelectorAll('.sketchbook-ideas')];
  pages.forEach((page, index) => {
    page.replaceChildren();
    page.setAttribute('aria-label', 'Sketchbook page ' + (index + 1));
  });
  let pageIndex = 0;
  let caretField;
  let caretOffset;
  let destination;

  function nextPage() {
    pageIndex++;
    if (pageIndex < pages.length) return;
    const spread = spreadTemplate.cloneNode(true);
    spreads.at(-1).after(spread);
    spreads.push(spread);
    for (const page of spread.querySelectorAll('.sketchbook-ideas')) {
      pages.push(page);
      page.setAttribute('aria-label', 'Sketchbook page ' + pages.length);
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
      const page = pages[pageIndex];
      page.append(item);
      if (item.getBoundingClientRect().bottom > page.getBoundingClientRect().bottom) {
        nextPage();
        pages[pageIndex].append(item);
      }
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
  function placeImageRow(images) {
    const row = document.createElement('li');
    row.className = 'sketchbook-image-row';

    for (const image of images) {
      const link = document.createElement('a');
      link.href = image.source;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      const thumbnail = document.createElement('img');
      thumbnail.src = image.thumbnail;
      thumbnail.alt = image.title;
      thumbnail.loading = 'lazy';
      const caption = document.createElement('span');
      caption.textContent = image.title;
      link.append(thumbnail, caption);
      const tile = document.createElement('div');
      tile.className = 'sketchbook-saved-image';
      link.draggable = true;
      thumbnail.draggable = false;
      link.dataset.imageId = image.id;
      link.setAttribute('aria-keyshortcuts', 'Alt+ArrowLeft Alt+ArrowRight');
      link.addEventListener('dragstart', event => {
        draggedImageId = image.id;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', image.id);
      });
      link.addEventListener('dragend', () => {
        draggedImageId = undefined;
        sketchbook.querySelector('.image-drop-target')?.classList.remove('image-drop-target');
      });
      tile.addEventListener('dragover', event => {
        if (!draggedImageId || draggedImageId === image.id) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        tile.classList.add('image-drop-target');
      });
      tile.addEventListener('dragleave', event => {
        if (!tile.contains(event.relatedTarget)) tile.classList.remove('image-drop-target');
      });
      tile.addEventListener('drop', event => {
        if (!draggedImageId || draggedImageId === image.id) return;
        event.preventDefault();
        const sourceId = draggedImageId;
        draggedImageId = undefined;
        tile.classList.remove('image-drop-target');
        moveSavedImage(sourceId, image.id);
      });
      link.addEventListener('keydown', event => {
        if (!event.altKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        const index = currentBook.images.findIndex(entry => entry.id === image.id);
        const neighbor = currentBook.images[index + (event.key === 'ArrowLeft' ? -1 : 1)];
        if (neighbor) moveSavedImage(image.id, neighbor.id);
      });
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
      tile.append(link, remove);
      row.append(tile);
    }

    const page = pages[pageIndex];
    page.append(row);
    if (row.getBoundingClientRect().bottom > page.getBoundingClientRect().bottom) {
      nextPage();
      pages[pageIndex].append(row);
    }
  }

  const images = currentBook.images ?? [];
  let galleryPlaced = false;

  function placeImageGallery() {
    for (let index = 0; index < images.length; index += 2) {
      placeImageRow(images.slice(index, index + 2));
    }
    galleryPlaced = true;
  }

  let demoIdea;
  for (const idea of selectedIdeas.values()) {
    if (idea.isDemo) {
      demoIdea = idea;
      continue;
    }
    if (!galleryPlaced && idea.afterImageCount > 0) placeImageGallery();
    placeIdea(idea);
  }
  if (!galleryPlaced) placeImageGallery();
  if (demoIdea) placeIdea(demoIdea);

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
