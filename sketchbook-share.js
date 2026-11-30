function safeWebUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href;
  } catch {}
  return '';
}

function renderSnapshot(book) {
  if (!book || typeof book.title !== 'string' || !Array.isArray(book.ideas) || !Array.isArray(book.images)) {
    throw Error('Invalid sketchbook snapshot');
  }
  document.querySelector('h1').textContent = book.title;
  const ideas = document.querySelector('.shared-ideas');
  for (const idea of book.ideas) {
    if (!idea || typeof idea.title !== 'string') continue;
    const item = document.createElement('li');
    const title = document.createElement('strong');
    title.textContent = idea.title;
    item.append(title);
    if (typeof idea.text === 'string' && idea.text) {
      const note = document.createElement('p');
      note.textContent = idea.text;
      item.append(note);
    }
    ideas.append(item);
  }
  const images = document.querySelector('.shared-images');
  for (const image of book.images) {
    const thumbnail = safeWebUrl(image?.thumbnail);
    const source = safeWebUrl(image?.source);
    if (!thumbnail || !source) continue;
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = source;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const img = document.createElement('img');
    img.src = thumbnail;
    img.alt = image.title || 'Saved image';
    img.loading = 'lazy';
    link.append(img);
    const credit = document.createElement('p');
    credit.textContent = img.alt + ' · ' + (image.credit || 'Unknown creator');
    if (image.license) {
      const url = safeWebUrl(image.licenseUrl);
      const license = document.createElement(url ? 'a' : 'span');
      if (url) license.href = url;
      license.textContent = image.license;
      credit.append(' · ', license);
    }
    item.append(link, credit);
    images.append(item);
  }
}

function loadSnapshot() {
  const status = document.querySelector('.shared-status');
  document.querySelector('h1').textContent = 'Shared Sketchbook';
  document.querySelector('.shared-ideas').replaceChildren();
  document.querySelector('.shared-images').replaceChildren();
  try {
    const data = new URLSearchParams(location.hash.slice(1)).get('book');
    renderSnapshot(JSON.parse(data));
    status.textContent = 'Read-only snapshot';
  } catch {
    status.textContent = 'This sketchbook link is missing or incomplete.';
  }
}

window.addEventListener('hashchange', loadSnapshot);
loadSnapshot();
