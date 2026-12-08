import { loadCommunityStore } from './community-posts.js?v=cover-quality-3';

function safeWebUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href;
  } catch {}
  return '';
}

export function renderSnapshot(book, doc = document, includeUploads = doc !== document) {
  if (!book || typeof book.title !== 'string' || !Array.isArray(book.ideas) || !Array.isArray(book.images)) {
    throw Error('Invalid sketchbook snapshot');
  }
  doc.querySelector('h1').textContent = book.title;
  const ideas = doc.querySelector('.shared-ideas');
  for (const idea of book.ideas) {
    if (!idea || typeof idea.title !== 'string') continue;
    const item = doc.createElement('li');
    const title = doc.createElement('strong');
    title.textContent = idea.title;
    item.append(title);
    if (typeof idea.text === 'string' && idea.text) {
      const note = doc.createElement('p');
      note.textContent = idea.text;
      item.append(note);
    }
    ideas.append(item);
  }
  const images = doc.querySelector('.shared-images');
  for (const image of book.images) {
    if (image?.isCover === true) continue;
    const uploaded = includeUploads && image?.uploaded === true;
    const thumbnail = uploaded && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(image.thumbnail)
      ? image.thumbnail
      : safeWebUrl(image?.thumbnail);
    const source = safeWebUrl(image?.source);
    if (!thumbnail || (!uploaded && !source)) continue;
    const item = doc.createElement('li');
    const link = doc.createElement(uploaded ? 'div' : 'a');
    if (!uploaded) {
      link.href = source;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    const img = doc.createElement('img');
    img.src = thumbnail;
    img.alt = image.title || 'Saved image';
    img.loading = doc === document ? 'lazy' : 'eager';
    link.append(img);
    const credit = doc.createElement('p');
    credit.textContent = uploaded ? img.alt : img.alt + ' · ' + (image.credit || 'Unknown creator');
    if (image.license) {
      const url = safeWebUrl(image.licenseUrl);
      const license = doc.createElement(url ? 'a' : 'span');
      if (url) license.href = url;
      license.textContent = image.license;
      credit.append(' · ', license);
    }
    item.append(link, credit);
    images.append(item);
  }
}

let loadVersion = 0;

async function loadSnapshot() {
  const version = ++loadVersion;
  const status = document.querySelector('.shared-status');
  document.querySelector('h1').textContent = 'Shared Sketchbook';
  document.querySelector('.shared-ideas').replaceChildren();
  document.querySelector('.shared-images').replaceChildren();
  status.textContent = 'Loading sketchbook…';
  try {
    const params = new URLSearchParams(location.search);
    const id = params.get('id');
    const postId = params.get('community');
    let book;
    if (postId !== null) {
      if (!/^[A-Za-z0-9]{20}$/.test(postId)) throw Error('Invalid post ID');
      const back = document.querySelector('#shared-back');
      back.href = './community.html';
      back.textContent = '← Community';
      const store = await loadCommunityStore();
      const post = await store.get(postId);
      book = post?.book;
      if (post) {
        const author = document.querySelector('#shared-author');
        author.textContent = post.authorName?.trim() ? 'By ' + post.authorName : 'By a PinWork member';
        author.hidden = false;
      }
      if (post && (await store.user())?.uid === post.ownerId) {
        const remove = document.querySelector('#remove-community-post');
        remove.hidden = false;
        remove.onclick = async () => {
          if (!window.confirm('Remove this sketchbook from Community?')) return;
          remove.disabled = true;
          try {
            await store.remove(postId);
            location.href = './community.html';
          } catch (error) {
            console.error('Could not remove community post.', error);
            status.textContent = 'Could not remove this post. Try again later.';
            remove.disabled = false;
          }
        };
      }
    } else if (id !== null) {
      if (!/^[A-Za-z0-9]{20}$/.test(id)) throw Error('Invalid sketchbook ID');
      const [{ db }, { doc, getDoc }] = await Promise.all([
        import('./firebase.js'),
        import('https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js'),
      ]);
      const snapshot = await getDoc(doc(db, 'sharedSketchbooks', id));
      book = snapshot.data()?.book;
    } else {
      const data = new URLSearchParams(location.hash.slice(1)).get('book');
      book = JSON.parse(data);
    }
    if (version !== loadVersion) return;
    renderSnapshot(book, document, postId !== null);
    status.textContent = 'Read-only snapshot';
  } catch (error) {
    if (version !== loadVersion) return;
    status.textContent = ['unavailable', 'permission-denied'].includes(error.code)
      ? 'This sketchbook could not be loaded. Try again later.'
      : 'This sketchbook link is missing or incomplete.';
  }
}

if (document.querySelector('.shared-status')) {
  window.addEventListener('hashchange', loadSnapshot);
  loadSnapshot();
}
