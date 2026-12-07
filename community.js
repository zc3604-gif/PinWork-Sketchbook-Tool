import { communityImageUrl, loadCommunityStore } from './community-posts.js';
import { geometricCover } from './sketchbook-cover.js';

function sketchbookCard(post) {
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
  link.append(cover, title);
  return link;
}

function showPosts(id, posts, emptyMessage) {
  const grid = document.getElementById(id);
  const message = document.getElementById(id + '-message');
  grid.replaceChildren(...posts.map(sketchbookCard));
  message.textContent = emptyMessage;
  message.hidden = posts.length > 0;
}

async function loadFeed() {
  const status = document.querySelector('.community-status');
  const posted = new URLSearchParams(location.search).get('posted');
  if (posted === '1') {
    status.textContent = 'Sketchbook posted.';
    status.hidden = false;
    history.replaceState(null, '', location.pathname);
  }
  try {
    const store = await loadCommunityStore();
    const posts = await store.list();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const picks = posts.filter(post => (post.postedAt?.toMillis?.() ?? 0) >= today.getTime()).slice(0, 3);
    const picked = new Set(picks.map(post => post.id));
    showPosts('daily-picks', picks, 'No picks yet today.');
    showPosts('featured', posts.filter(post => !picked.has(post.id)), 'No featured sketchbooks yet.');
  } catch (error) {
    console.error('Could not load community posts.', error);
    document.querySelectorAll('.community-message').forEach(message => { message.hidden = true; });
    status.textContent = 'Community posts are unavailable right now.';
    status.hidden = false;
  }
}

loadFeed();
