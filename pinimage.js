import { sketchbookStorage } from './sketchbook-storage.js';

const imageSearch = document.querySelector('.pinimage-search');
const imageQuery = imageSearch.elements.q;
const imageResults = document.querySelector('.pinimage-results');
const imageGrid = imageResults.querySelector('.pinimage-results-grid');
const imageStatus = imageResults.querySelector('.pinimage-status');
let currentSearch;
let resultProvider = 'Openverse';
const sketchbookToggle = document.querySelector('.pinimage-sketchbook-toggle');
const sketchbookPanel = document.querySelector('#pinimage-sketchbook-panel');
const activeBookSelect = document.querySelector('#pinimage-active-book');
const editorFrame = document.querySelector('.pinimage-editor');
const noSketchbooks = document.querySelector('.pinimage-sketchbook-empty');

function setSketchbookOpen(open) {
  sketchbookPanel.hidden = !open;
  sketchbookToggle.setAttribute('aria-expanded', String(open));
  sketchbookToggle.textContent = open ? 'Fold' : 'Unfold';
  if (open && editorFrame.contentWindow) {
    const origin = location.protocol === 'file:' ? '*' : location.origin;
    editorFrame.contentWindow.postMessage({ type: 'pinwork:refresh-editor' }, origin);
  }
}

function openSketchbookEditor(id) {
  editorFrame.hidden = !id;
  if (!id) return;
  sketchbookStorage.remember(id);
  const url = new URL('./explore.html', location.href);
  url.searchParams.set('editor', '1');
  url.searchParams.set('book', id);
  editorFrame.src = url.href;
}

const availableBooks = sketchbookStorage.list();
const requestedId = new URLSearchParams(location.search).get('book') ?? sketchbookStorage.lastOpened();
availableBooks.forEach(book => activeBookSelect.add(new Option(book.title, book.id)));
activeBookSelect.value = availableBooks.some(book => book.id === requestedId)
  ? requestedId
  : (availableBooks[0]?.id ?? '');
activeBookSelect.disabled = availableBooks.length === 0;
noSketchbooks.hidden = availableBooks.length > 0;
openSketchbookEditor(activeBookSelect.value);

sketchbookToggle.addEventListener('click', () => setSketchbookOpen(sketchbookPanel.hidden));
activeBookSelect.addEventListener('change', () => openSketchbookEditor(activeBookSelect.value));
imageQuery.addEventListener('input', () => {
  if (!imageQuery.value.trim()) {
    currentSearch?.abort();
    imageResults.hidden = true;
    setSketchbookOpen(true);
  }
});

const picker = document.querySelector('.pinimage-picker');
const bookSelect = picker.querySelector('select');
const pickerStatus = picker.querySelector('.pinimage-picker-status');
let imageToSave;

function chooseSketchbook(image, button) {
  imageToSave = { image, button };
  const books = sketchbookStorage.list();
  const placeholder = new Option('Select a sketchbook', '', true, true);
  placeholder.disabled = true;
  bookSelect.replaceChildren(placeholder);
  books.forEach((book, index) => {
    const duplicate = books.some(entry => entry.id !== book.id && entry.title === book.title);
    bookSelect.add(new Option(duplicate ? book.title + ' (book ' + (index + 1) + ')' : book.title, book.id));
  });
  picker.querySelector('[type="submit"]').disabled = books.length === 0;
  pickerStatus.textContent = books.length ? '' : 'Create a sketchbook in your collection first.';
  picker.showModal();
}

picker.querySelector('[data-cancel-image]').addEventListener('click', () => picker.close());
picker.querySelector('form').addEventListener('submit', event => {
  event.preventDefault();
  if (!sketchbookStorage.addImage(bookSelect.value, imageToSave.image)) {
    pickerStatus.textContent = 'Could not save to this sketchbook. Try another one.';
    return;
  }
  imageToSave.button.textContent = 'Added';
  picker.close();
});

function webUrl(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
}

function updateResultCount() {
  const count = imageGrid.childElementCount;
  imageStatus.textContent = count
    ? count + ' ' + resultProvider + (count === 1 ? ' result' : ' results')
    : 'No images found. Try a different search.';
}

function renderImage(result) {
  const thumbnail = webUrl(result.thumbnail);
  const source = webUrl(result.foreign_landing_url);
  if (!thumbnail || !source) return;

  const item = document.createElement('li');
  const link = document.createElement('a');
  link.href = source;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';

  const title = result.title || 'Untitled image';
  const image = document.createElement('img');
  image.addEventListener('error', () => {
    if (!item.isConnected) return;
    item.remove();
    updateResultCount();
  }, { once: true });
  image.src = thumbnail;
  image.alt = '';
  image.loading = 'lazy';
  const label = document.createElement('strong');
  label.textContent = title;
  link.append(image, label);

  const credit = document.createElement('p');
  credit.textContent = (result.creator || 'Unknown creator') + ' · ';
  const licenseUrl = webUrl(result.license_url);
  const license = document.createElement(licenseUrl ? 'a' : 'span');
  license.textContent = [result.license?.toUpperCase(), result.license_version].filter(Boolean).join(' ');
  if (licenseUrl) license.href = licenseUrl;
  credit.append(license);
  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'pill pinimage-add';
  add.textContent = 'Add';
  add.setAttribute('aria-label', 'Add ' + title + ' to sketchbook');
  add.addEventListener('click', () => chooseSketchbook({
    id: result.id || source,
    title, thumbnail, source, licenseUrl,
    credit: result.creator || 'Unknown creator',
    license: license.textContent,
  }, add));
  item.append(link, credit, add);
  imageGrid.append(item);
}

function commonsText(value) {
  const template = document.createElement('template');
  template.innerHTML = value ?? '';
  return template.content.textContent.trim();
}

async function searchWikimediaCommons(query, signal) {
  const endpoint = new URL('https://commons.wikimedia.org/w/api.php');
  endpoint.search = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    origin: '*',
    generator: 'search',
    gsrnamespace: '6',
    gsrsearch: query + ' filetype:bitmap',
    gsrlimit: '20',
    prop: 'imageinfo',
    iiprop: 'url|extmetadata|mime',
    iiurlwidth: '500',
    iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl',
  });
  const response = await fetch(endpoint, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
  });
  if (!response.ok) throw Error('Wikimedia Commons HTTP ' + response.status);
  const data = await response.json();
  if (data.error) throw Error('Wikimedia Commons ' + data.error.code);
  if (signal.aborted) return;

  const pages = data.query?.pages ?? [];
  for (const page of pages.sort((a, b) => a.index - b.index)) {
    const image = page.imageinfo?.[0];
    if (!image?.mime?.startsWith('image/')) continue;
    const metadata = image.extmetadata;
    renderImage({
      id: 'commons:' + page.pageid,
      title: page.title.replace(/^File:/, ''),
      thumbnail: image.thumburl ?? image.url,
      foreign_landing_url: image.descriptionurl,
      creator: commonsText(metadata?.Artist?.value),
      license: commonsText(metadata?.LicenseShortName?.value),
      license_url: metadata?.LicenseUrl?.value,
    });
  }
}

imageSearch.addEventListener('submit', async event => {
  event.preventDefault();
  const query = imageQuery.value.trim();
  if (!query) return;
  currentSearch?.abort();
  const request = new AbortController();
  currentSearch = request;
  setSketchbookOpen(false);
  imageResults.hidden = false;
  imageGrid.replaceChildren();
  resultProvider = 'Openverse';
  imageStatus.textContent = 'Searching Openverse…';

  const endpoint = new URL('https://api.openverse.org/v1/images/');
  endpoint.searchParams.set('q', query);
  const resultLimit = 50;
  const pageSize = 20;
  endpoint.searchParams.set('page_size', String(pageSize));

  try {
    for (let offset = 0; offset < resultLimit; offset += pageSize) {
      endpoint.searchParams.set('page', String(offset / pageSize + 1));
      const response = await fetch(endpoint, { signal: AbortSignal.any([request.signal, AbortSignal.timeout(15_000)]) });
      if (!response.ok) throw Error('Openverse HTTP ' + response.status);
      const { results } = await response.json();
      if (request.signal.aborted) return;
      results.slice(0, resultLimit - offset).forEach(renderImage);
      if (results.length < pageSize) break;
    }
    updateResultCount();
  } catch {
    if (request.signal.aborted) return;
    if (imageGrid.childElementCount) {
      updateResultCount();
      return;
    }
    resultProvider = 'Wikimedia Commons';
    imageStatus.textContent = 'Openverse is unavailable. Searching Wikimedia Commons…';
    try {
      await searchWikimediaCommons(query, request.signal);
      if (!request.signal.aborted) updateResultCount();
    } catch {
      if (!request.signal.aborted) imageStatus.textContent = 'Image search is unavailable. Try again.';
    }
  }
});
