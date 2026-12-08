export const sketchbookStorage = (() => {
  let key = 'pinwork.sketchbooks.v1';
  let lastOpenedKey = 'pinwork.lastSketchbook.v1';
  let writeCloud;

  async function initialize() {
    try {
      const [{ auth, db }, firestore] = await Promise.all([
        import('./firebase.js'),
        import('https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js'),
      ]);
      await auth.authStateReady();
      const userId = auth.currentUser?.uid;

      auth.onAuthStateChanged(user => {
        if (user?.uid !== userId) location.reload();
      });
      if (!userId) return;

      key += ':' + userId;
      lastOpenedKey += ':' + userId;
      const books = firestore.collection(db, 'users', userId, 'sketchbooks');
      writeCloud = book => firestore.setDoc(firestore.doc(books, book.id), book);

      const beforeLoad = new Map(records().map(book => [book.id, JSON.stringify(book)]));
      const snapshot = await firestore.getDocs(books);
      if (snapshot.metadata.fromCache) return;

      const loaded = new Map(snapshot.docs.map(doc => [doc.id, { ...doc.data(), id: doc.id }]));
      // Keep edits another PinWork tab or frame made while this query was running.
      const current = records();
      for (const book of current) {
        // A book can be saved locally even if its first cloud write has not succeeded.
        if (!loaded.has(book.id) || beforeLoad.get(book.id) !== JSON.stringify(book)) {
          loaded.set(book.id, book);
        } else if (hasLegacyCover(book)) {
          const saved = loaded.get(book.id);
          if (!saved?.deleted && !saved?.coverDrawing) {
            // A rejected Firestore write may have left the only copy in this browser.
            loaded.set(book.id, { ...(saved ?? book), coverDrawing: book.coverDrawing });
          }
        }
      }
      const ordered = current.flatMap(book => {
        const saved = loaded.get(book.id);
        loaded.delete(book.id);
        return saved ? [saved] : [];
      });
      cache([...ordered, ...loaded.values()]);
    } catch (error) {
      console.error('Could not load sketchbooks from Firestore.', error);
    }
  }

  function cache(books) {
    const serialized = JSON.stringify(books);
    if (localStorage.getItem(key) !== serialized) localStorage.setItem(key, serialized);
  }

  function isStorageEvent(event) {
    return event.key === key;
  }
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

  function hasLegacyCover(book) {
    return book.coverDrawing?.some(stroke => Array.isArray(stroke.points[0]));
  }

  function normalizeCover(book) {
    if (!hasLegacyCover(book)) return book;
    return {
      ...book,
      coverDrawing: book.coverDrawing.map(stroke => ({ ...stroke, points: stroke.points.flat() })),
    };
  }

  function read() {
    return records().filter(book => !book.deleted).map(normalizeCover);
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
      cache(books);
      if (writeCloud) {
        // Use the same JSON-safe data as the browser copy.
        writeCloud(JSON.parse(JSON.stringify(book))).catch(error => {
          console.error('Could not sync sketchbook to Firestore.', error);
        });
      }
      return true;
    } catch (error) {
      console.error('Could not save sketchbook locally.', error);
      return false;
    }
  }

  function save(book, { pageCountChanged = false, imagesChanged = false } = {}) {
    if (isDeleted(book.id)) return false;
    const existing = read().find(entry => entry.id === book.id);
    const saved = { ...book, images: (imagesChanged ? book.images : existing?.images ?? book.images) ?? [] };
    delete saved.coverSeed;
    if (existing?.coverDrawing) saved.coverDrawing = existing.coverDrawing;
    if (existing?.coverImage) saved.coverImage = existing.coverImage;
    if (!pageCountChanged && existing?.minimumPages !== undefined) saved.minimumPages = existing.minimumPages;
    return write(saved);
  }

  function saveCoverImage(id, coverImage) {
    const book = list().find(entry => entry.id === id);
    if (!book) return false;
    const updated = { ...book, coverImage };
    if (new TextEncoder().encode(JSON.stringify(updated)).byteLength > 700_000) return false;
    return write(updated);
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

  function addUploads(id, uploads) {
    const book = list().find(entry => entry.id === id);
    if (!book) return { added: 0, images: null };
    book.images ??= [];
    const encoder = new TextEncoder();
    let remaining = 700_000 - encoder.encode(JSON.stringify(book)).byteLength;
    let added = 0;
    for (const image of uploads) {
      const size = encoder.encode(JSON.stringify(image)).byteLength + 1;
      if (size > remaining) continue;
      book.images.push(image);
      remaining -= size;
      added++;
    }
    return added && write(book) ? { added, images: book.images } : { added: 0, images: null };
  }

  function placeImage(bookId, imageId, placement) {
    const book = read().find(entry => entry.id === bookId);
    const image = book?.images?.find(entry => entry.id === imageId);
    if (!image) return null;
    image.placement = placement;
    return write(book) ? book.images : null;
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
    try { localStorage.setItem(lastOpenedKey, id); } catch {}
  }

  function lastOpened() {
    try { return localStorage.getItem(lastOpenedKey); } catch { return null; }
  }

  return { initialize, isStorageEvent, read, save, saveCoverImage, create, remove, isDeleted, list, addImage, addUploads, placeImage, removeImage, remember, lastOpened };
})();

await sketchbookStorage.initialize();
