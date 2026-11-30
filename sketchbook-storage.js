const sketchbookStorage = (() => {
  const key = 'pinwork.sketchbooks.v1';
  const defaults = [
    {
      "id": "4009bea7-8e9e-49ff-ad86-179b7fcfb9bf",
      "title": "Example : Hmong Culture Club",
      "ideas": [
        {
          "key": "mjouj (hmong flag) colors",
          "title": "Mjouj (Hmong flag) colors",
          "text": "Take some notes",
          "afterImageCount": 0
        },
        {
          "key": "custom:4009bea7-8e9e-49ff-ad86-179b7fcfb9bf",
          "title": "Saved Pictures",
          "text": "",
          "afterImageCount": 0
        },
        {
          "key": "tusks and tribal masks",
          "title": "Tusks and Tribal Masks",
          "text": "",
          "afterImageCount": 2
        },
        {
          "key": "laos map background",
          "title": "Laos Map Background",
          "text": " After Laos became a French protectorate in 1893, Hmong communities experienced both anti-colonial tensions and political shifts\n ",
          "afterImageCount": 2
        },
        {
          "key": "gourd shakers decoration",
          "title": "Gourd Shakers Decoration",
          "text": "Combine natural dried gourds with hand-painted details, carved wood, cowrie shells, or beaded netting to serve as table, shelf, or mantle accents",
          "afterImageCount": 2
        },
        {
          "key": "custom:1d32b0fc-259d-4885-8f27-805068eeab39",
          "title": "Untitled idea",
          "text": "Hit Enter after \"Untitled Idea\" to Add more Your Own Ideas",
          "afterImageCount": 2
        }
      ],
      "images": [
        {
          "id": "a18f9b0e-e880-42c0-bb1f-428433b29ef1",
          "title": "Hmong Girls",
          "thumbnail": "https://api.openverse.org/v1/images/a18f9b0e-e880-42c0-bb1f-428433b29ef1/thumb/",
          "source": "https://www.flickr.com/photos/28705377@N04/5305907680",
          "licenseUrl": "https://creativecommons.org/licenses/by/2.0/",
          "credit": "John Pavelka",
          "license": "BY 2.0"
        },
        {
          "id": "ff57826a-a0e3-47ec-ace7-65255727670f",
          "title": "Hmong Cross Stitching - Shirt Design",
          "thumbnail": "https://api.openverse.org/v1/images/ff57826a-a0e3-47ec-ace7-65255727670f/thumb/",
          "source": "https://www.flickr.com/photos/40732566413@N01/2210667638",
          "licenseUrl": "https://creativecommons.org/licenses/by/2.0/",
          "credit": "grjenkin",
          "license": "BY 2.0"
        }
      ]
    },
  ];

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
    if (isDeleted(book.id)) return false;
    const existing = read().find(entry => entry.id === book.id);
    return write({ ...book, images: existing?.images ?? book.images ?? [] });
  }

  function remove(id) {
    return write({ id, deleted: true });
  }

  function create(title = 'Untitled Sketchbook') {
    const id = crypto.randomUUID();
    return { id, title, ideas: [{ key: 'custom:' + id, title: 'Untitled idea', text: '', isDemo: true }] };
  }

  function list() {
    const saved = read();
    return [
      ...defaults.filter(book => !isDeleted(book.id)).map(book => saved.find(entry => entry.id === book.id) ?? structuredClone(book)),
      ...saved.filter(book => !defaults.some(entry => entry.id === book.id)),
    ];
  }

  function addImage(id, image) {
    const book = list().find(entry => entry.id === id);
    if (!book) return false;
    const images = book.images ?? [];
    if (images.some(entry => entry.id === image.id)) return true;
    return write({ ...book, images: [...images, image] });
  }

  function removeImage(bookId, imageId) {
    const book = read().find(entry => entry.id === bookId);
    const index = book?.images?.findIndex(image => image.id === imageId) ?? -1;
    if (index < 0) return null;
    book.images.splice(index, 1);
    for (const idea of book.ideas) {
      if (idea.afterImageCount > index) idea.afterImageCount--;
    }
    return write(book) ? book : null;
  }

  function remember(id) {
    try { localStorage.setItem('pinwork.lastSketchbook.v1', id); } catch {}
  }

  function lastOpened() {
    try { return localStorage.getItem('pinwork.lastSketchbook.v1'); } catch { return null; }
  }

  return { read, save, create, remove, isDeleted, list, addImage, removeImage, remember, lastOpened };
})();
