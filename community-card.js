import { communityImageUrl } from './community-posts.js';
import { geometricCover } from './sketchbook-cover.js';

export function sketchbookCardLink(post) {
  const link = document.createElement('a');
  link.className = 'community-card';
  link.href = './sketchbook-share.html?community=' + encodeURIComponent(post.id);
  const cover = document.createElement('span');
  cover.className = 'community-cover';
  const face = document.createElement('span');
  face.className = 'community-cover-face';
  const thumbnail = communityImageUrl(post.thumbnail);
  if (Number.isInteger(post.coverSeed)) {
    face.append(geometricCover(post.coverSeed));
  } else if (thumbnail) {
    const img = document.createElement('img');
    img.src = thumbnail;
    img.alt = '';
    img.loading = 'lazy';
    face.append(img);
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
