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
const ideasPerPage = 5;
const titleField = document.querySelector('#book-title');
const bookUrl = new URL(window.location.href);
const requestedBook = bookUrl.searchParams.get('book');
const savedBook = sketchbookStorage.read().find(book => book.id === requestedBook);
let currentBook = savedBook ?? sketchbookStorage.create(titleField.value);
const selectedIdeas = new Map(currentBook.ideas.map(idea => [idea.title.toLowerCase(), idea]));
titleField.value = currentBook.title;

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
  titleField.value = book.title;
  selectedIdeas.clear();
  for (const idea of book.ideas) selectedIdeas.set(idea.title.toLowerCase(), idea);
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

function paginateSketchbook(edited, newIdea) {
  firstSpread.hidden = false;
  const spreads = [firstSpread];
  sketchbook.querySelectorAll('.sketchbook-pages + .sketchbook-pages').forEach(spread => spread.remove());
  const pages = [...firstSpread.querySelectorAll('.sketchbook-ideas')];
  pages.forEach((page, index) => {
    page.replaceChildren();
    page.setAttribute('aria-label', 'Sketchbook page ' + (index + 1));
  });
  let pageIndex = 0;
  let ideasOnPage = 0;
  let caretField;
  let caretOffset;
  let destination;

  function nextPage() {
    pageIndex++;
    ideasOnPage = 0;
    if (pageIndex < pages.length) return;
    const spread = spreadTemplate.cloneNode(true);
    spreads.at(-1).after(spread);
    spreads.push(spread);
    for (const page of spread.querySelectorAll('.sketchbook-ideas')) {
      pages.push(page);
      page.setAttribute('aria-label', 'Sketchbook page ' + pages.length);
    }
  }

  for (const idea of selectedIdeas.values()) {
    if (ideasOnPage === ideasPerPage) nextPage();
    let offset = 0;
    while (true) {
      const page = pages[pageIndex];
      const item = document.createElement('li');
      if (offset === 0) {
        const title = document.createElement('span');
        title.textContent = idea.title;
        item.append(title);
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
      if (edited?.idea === idea && edited.caret >= offset && edited.caret <= offset + length) {
        caretField = note;
        caretOffset = edited.caret - offset;
      }
      if (offset === 0) {
        ideasOnPage++;
        if (idea === newIdea) destination = Math.floor(pageIndex / 2);
      }
      offset += length;
      if (offset >= idea.text.length) break;
      nextPage();
    }
  }
  if (caretField) destination = spreads.indexOf(caretField.closest('.sketchbook-pages'));
  showSpread(destination ?? activeSpread);
  if (caretField) {
    caretField.focus();
    caretField.setSelectionRange(caretOffset, caretOffset);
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

sketchbook.addEventListener('input', editNote);
sketchbook.addEventListener('compositionend', editNote);
window.addEventListener('resize', () => paginateSketchbook());
document.fonts.ready.then(() => paginateSketchbook());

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
    else selectedIdeas.set(key, { title, text: '' });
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
