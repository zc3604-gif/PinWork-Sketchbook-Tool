import { communityCoverUrl, snapshotCoverMarker } from './community-posts.js?v=cover-quality-3';

export function sketchbookCardLink(post, store) {
  const link = document.createElement('a');
  link.className = 'community-card';
  link.href = './sketchbook-share.html?community=' + encodeURIComponent(post.id);
  const cover = document.createElement('span');
  cover.className = 'community-cover';
  const face = document.createElement('span');
  face.className = 'community-cover-face';
  function showThumbnail(thumbnail, isSavedImage = false) {
    if (!thumbnail) return;
    const img = document.createElement('img');
    img.src = thumbnail;
    if (!isSavedImage && thumbnail.startsWith('data:')) {
      img.addEventListener('load', () => {
        img.classList.toggle('community-cover-drawing', img.naturalHeight > img.naturalWidth);
      });
    }
    img.alt = '';
    img.loading = 'lazy';
    face.append(img);
  }
  if (post.thumbnail === snapshotCoverMarker) {
    store.coverThumbnail(post.id).then(thumbnail => showThumbnail(thumbnail, true)).catch(error => {
      console.error('Could not load Community cover.', error);
    });
  } else {
    showThumbnail(communityCoverUrl(post.thumbnail));
  }
  cover.append(face);
  const title = document.createElement('span');
  title.className = 'community-card-title';
  title.textContent = post.title;
  const author = document.createElement('span');
  author.className = 'community-author';
  author.textContent = post.authorName?.trim() ? 'By ' + post.authorName : 'By a PinWork member';
  link.append(cover, title, author);

  return link;
}
