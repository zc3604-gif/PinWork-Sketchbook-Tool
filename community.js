import { loadCommunityStore } from './community-posts.js?v=cover-quality-2';
import { sketchbookCardLink } from './community-card.js?v=cover-quality-2';

const status = document.querySelector('.community-status');
const savedToggle = document.querySelector('#community-saved-toggle');
const savedSection = document.querySelector('#community-saved-section');
const feedSections = [...document.querySelectorAll('.community-section:not(#community-saved-section)')];
let store;
let account;
let saved = new Set();
let savedView = false;

function showStatus(message) {
  status.textContent = message;
  status.hidden = !message;
}

function sketchbookCard(post) {
  const link = sketchbookCardLink(post, store);
  const card = document.createElement('article');
  const actions = document.createElement('div');
  actions.className = 'community-card-actions';
  const save = document.createElement('button');
  save.type = 'button';
  save.className = 'pill';
  actions.append(save);
  function updateSave() {
    const selected = saved.has(post.id);
    save.textContent = selected ? '★' : '☆';
    const label = selected ? 'Remove saved sketchbook' : 'Save sketchbook';
    save.setAttribute('aria-label', label);
    save.title = label;
    save.setAttribute('aria-pressed', String(selected));
  }
  save.addEventListener('click', async () => {
    if (!account) return showStatus('Sign in from Home to save sketchbooks.');
    save.disabled = true;
    try {
      const selected = !saved.has(post.id);
      await store.setSaved(post.id, selected);
      if (selected) saved.add(post.id);
      else saved.delete(post.id);
      updateSave();
      showStatus('');
      if (savedView && !selected) {
        card.remove();
        document.getElementById('saved-message').hidden = Boolean(document.getElementById('saved').children.length);
        savedToggle.focus();
      }
    } catch (error) {
      console.error('Could not update saved sketchbook.', error);
      showStatus('Could not save this sketchbook. Try again later.');
    } finally {
      save.disabled = false;
    }
  });
  updateSave();
  card.append(link, actions);
  return card;
}

function showPosts(id, posts, emptyMessage) {
  const grid = document.getElementById(id);
  const message = document.getElementById(id + '-message');
  grid.replaceChildren(...posts.map(sketchbookCard));
  message.textContent = emptyMessage;
  message.hidden = posts.length > 0;
}

savedToggle.addEventListener('click', async () => {
  if (!account) return showStatus('Sign in from Home to see saved sketchbooks.');
  savedView = !savedView;
  savedToggle.setAttribute('aria-pressed', String(savedView));
  savedSection.hidden = !savedView;
  feedSections.forEach(section => { section.hidden = savedView; });
  if (!savedView) {
    await loadFeed();
    return;
  }
  savedToggle.disabled = true;
  try {
    showPosts('saved', await store.savedPosts(saved), 'No saved sketchbooks yet.');
  } catch (error) {
    console.error('Could not load saved sketchbooks.', error);
    showStatus('Could not load saved sketchbooks. Try again later.');
  } finally {
    savedToggle.disabled = false;
  }
});

async function loadFeed() {
  const posted = new URLSearchParams(location.search).get('posted');
  if (posted === '1') {
    status.textContent = 'Sketchbook posted.';
    status.hidden = false;
    history.replaceState(null, '', location.pathname);
  }
  try {
    store ??= await loadCommunityStore();
    const [posts, user] = await Promise.all([store.list(), store.user()]);
    account = user;
    if (account) {
      try {
        saved = await store.savedIds(account.uid);
      } catch (error) {
        console.error('Could not load saved sketchbooks.', error);
      }
    }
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
