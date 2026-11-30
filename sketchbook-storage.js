const sketchbookStorage = (() => {
  const key = 'pinwork.sketchbooks.v1';

  function records() {
    try {
      const books = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(books) ? books : [];
    } catch {
      return [];
    }
  }

  function read() {
    return records().filter(book => !book.deleted);
  }

  function isDeleted(id) {
    return records().some(book => book.id === id && book.deleted);
  }

  function write(book) {
    try {
      const books = records();
      const index = books.findIndex(existing => existing.id === book.id);
      if (index === -1) books.push(book);
      else books[index] = book;
      localStorage.setItem(key, JSON.stringify(books));
      return true;
    } catch (error) {
      console.error('Could not save sketchbook locally.', error);
      return false;
    }
  }

  function save(book) {
    return !isDeleted(book.id) && write(book);
  }

  function remove(id) {
    return write({ id, deleted: true });
  }

  function create(title = 'Untitled Sketchbook') {
    return { id: crypto.randomUUID(), title, ideas: [] };
  }

  return { read, save, create, remove, isDeleted };
})();
