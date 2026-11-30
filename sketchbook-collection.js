const isEmbedded = document.documentElement.classList.contains('collection-embedded');
const grid = document.querySelector('.notebook-grid');
const addCard = grid.querySelector('.add-book-card');
const template = document.querySelector('#notebook-template');
const search = document.querySelector('.collection-search');
const status = document.querySelector('.collection-status');
const notebookWindow = document.querySelector('.notebook-window');
const notebookWindowTitle = notebookWindow.querySelector('h2');
const notebookContent = notebookWindow.querySelector('.notebook-window-content');
const resume = notebookWindow.querySelector('.notebook-resume');

function showNotebook(book) {
  const saved = sketchbookStorage.read().find(entry => entry.id === book.id) ?? book;
  notebookWindowTitle.textContent = saved.title;
  notebookContent.replaceChildren();
  if (saved.ideas.length) {
    const list = document.createElement('ul');
    for (const idea of saved.ideas) {
      const item = document.createElement('li');
      const title = document.createElement('strong');
      title.textContent = idea.title;
      item.append(title);
      const note = document.createElement('textarea');
      note.className = 'notebook-window-note';
      note.rows = 1;
      note.value = idea.text;
      note.setAttribute('aria-label', 'Note for ' + idea.title);
      note.addEventListener('input', () => {
        const latest = sketchbookStorage.read().find(entry => entry.id === saved.id);
        const latestIdea = latest?.ideas.find(entry => (entry.key ?? entry.title.toLowerCase()) === (idea.key ?? idea.title.toLowerCase()));
        if (!latestIdea) return;
        latestIdea.text = note.value;
        sketchbookStorage.save(latest);
      });
      item.append(note);
      list.append(item);
    }
    notebookContent.append(list);
  }
  if (saved.images?.length) {
    const gallery = document.createElement('ul');
    gallery.className = 'notebook-image-grid';
    gallery.setAttribute('aria-label', 'Saved images');
    for (const image of saved.images) {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = image.source;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      const thumbnail = document.createElement('img');
      thumbnail.src = image.thumbnail;
      thumbnail.alt = image.title;
      thumbnail.loading = 'lazy';
      link.append(thumbnail);
      const credit = document.createElement('p');
      credit.textContent = image.title + ' · ' + image.credit;
      if (image.license) {
        const license = document.createElement(image.licenseUrl ? 'a' : 'span');
        license.textContent = image.license;
        if (image.licenseUrl) license.href = image.licenseUrl;
        credit.append(' · ', license);
      }
      item.append(link, credit);
      gallery.append(item);
    }
    notebookContent.append(gallery);
  }
  resume.href = './explore.html?book=' + encodeURIComponent(saved.id);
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
      showNotebook(book);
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
  name.addEventListener('blur', () => {
    name.value = name.value.trim() || title;
    edit.setAttribute('aria-label', 'Rename ' + name.value);
    open.setAttribute('aria-label', 'Open ' + name.value);
    remove.setAttribute('aria-label', 'Delete ' + name.value);
    filterBooks();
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
    if (event.key === 'pinwork.sketchbooks.v1') window.location.reload();
  });
}
