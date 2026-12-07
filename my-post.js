import { loadCommunityStore } from './community-posts.js?v=cover-quality-2';
import { sketchbookCardLink } from './community-card.js?v=cover-quality-2';

const grid = document.querySelector('#my-post-grid');
const status = document.querySelector('.community-status');

function showStatus(message) {
  status.textContent = message;
  status.hidden = !message;
}

function postCard(post, store) {
  const card = document.createElement('article');
  const actions = document.createElement('div');
  actions.className = 'community-card-actions';
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'pill';
  remove.textContent = 'Delete post';
  remove.setAttribute('aria-label', 'Delete post: ' + post.title);
  remove.addEventListener('click', async () => {
    if (!window.confirm('Remove "' + post.title + '" from Community? Your editable sketchbook will stay in Sketchbook Collection.')) return;
    remove.disabled = true;
    try {
      await store.remove(post.id);
      const next = card.nextElementSibling ?? card.previousElementSibling;
      card.remove();
      showStatus(grid.children.length ? 'Post deleted.' : 'No published sketchbooks yet.');
      next?.querySelector('a')?.focus();
    } catch (error) {
      console.error('Could not delete community post.', error);
      showStatus('Could not delete this post. Try again later.');
      remove.disabled = false;
    }
  });
  actions.append(remove);
  card.append(sketchbookCardLink(post, store), actions);
  return card;
}

async function loadPosts() {
  try {
    const store = await loadCommunityStore();
    if (!await store.user()) {
      showStatus('Sign in from Home to see your published sketchbooks.');
      return;
    }
    const posts = await store.listMine();
    grid.replaceChildren(...posts.map(post => postCard(post, store)));
    showStatus(posts.length ? '' : 'No published sketchbooks yet.');
  } catch (error) {
    console.error('Could not load your community posts.', error);
    showStatus('Could not load your posts. Try again later.');
  }
}

loadPosts();
