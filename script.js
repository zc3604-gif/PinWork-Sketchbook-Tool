const account = document.querySelector('.account');
const accountToggle = account.querySelector('.account-toggle');
const accountPanel = document.querySelector('#account-panel');

function setAccountOpen(open) {
  accountPanel.hidden = !open;
  accountToggle.setAttribute('aria-expanded', String(open));
}

accountToggle.addEventListener('click', () => setAccountOpen(accountPanel.hidden));
document.addEventListener('click', event => {
  if (!account.contains(event.target)) setAccountOpen(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !accountPanel.hidden) {
    setAccountOpen(false);
    accountToggle.focus();
  }
});

const stack = document.querySelector('.aesthetic-stack');
const card = stack.querySelector('.aesthetic-card');
const front = card.querySelector('.aesthetic-front');
const details = card.querySelector('.aesthetic-back');
const art = front.querySelector('.aesthetic-art');
const picture = art.querySelector('img');
const imageError = art.querySelector('.aesthetic-image-error');
const names = card.querySelectorAll('[data-aesthetic-name]');
const description = details.querySelector('.aesthetic-description');
const origin = details.querySelector('[data-aesthetic-origin]');
const era = details.querySelector('[data-aesthetic-era]');
const tags = details.querySelector('.aesthetic-tags');
const credit = details.querySelector('.aesthetic-credit');
const shuffle = document.querySelector('.aesthetic-shuffle');
const flip = document.querySelector('.aesthetic-flip');
const aestheticStatus = document.querySelector('.aesthetic-status');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let aesthetics = [];
let current = 0;
let flipped = false;
let shuffling = false;

function webUrl(path) {
  if (typeof path !== 'string' || !path.trim()) return '';
  try {
    const url = new URL(path, location.href);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
  } catch {
    return '';
  }
}

function showAesthetic(entry) {
  names.forEach(name => { name.textContent = entry.name; });
  front.setAttribute('aria-label', 'Flip card: ' + entry.name);
  description.textContent = entry.description;
  origin.textContent = entry.origin;
  era.textContent = entry.era;
  tags.replaceChildren(...entry.tags.map(tag => {
    const item = document.createElement('li');
    item.textContent = tag;
    return item;
  }));

  picture.classList.toggle('is-sideways', entry.sidewaysImage === true);
  picture.alt = typeof entry.alt === 'string' ? entry.alt : entry.name;
  picture.hidden = false;
  imageError.hidden = true;
  art.hidden = false;
  picture.src = webUrl(entry.imagePath);

  const source = webUrl(entry.imageSource);
  credit.hidden = !source;
  if (source) {
    credit.href = source;
    credit.textContent = typeof entry.imageCredit === 'string' ? entry.imageCredit : 'Image source';
  } else {
    credit.removeAttribute('href');
  }
  aestheticStatus.classList.add('aesthetic-status-quiet');
  aestheticStatus.textContent = 'Showing ' + entry.name + '.';
}

function setFlipped(showDetails) {
  flipped = showDetails;
  card.classList.toggle('is-flipped', flipped);
  front.inert = flipped;
  front.setAttribute('aria-hidden', String(flipped));
  details.inert = !flipped;
  details.setAttribute('aria-hidden', String(!flipped));
  flip.textContent = flipped ? 'Show image' : 'Flip card';
  flip.setAttribute('aria-expanded', String(flipped));
}

picture.addEventListener('error', () => {
  picture.hidden = true;
  imageError.hidden = false;
});
front.addEventListener('click', () => {
  if (shuffling) return;
  flip.focus({ preventScroll: true });
  setFlipped(true);
});
flip.addEventListener('click', () => {
  if (!shuffling) setFlipped(!flipped);
});

shuffle.addEventListener('click', async () => {
  if (shuffling || aesthetics.length < 2) return;
  shuffling = true;
  const slot = Math.floor(Math.random() * (aesthetics.length - 1));
  const next = slot >= current ? slot + 1 : slot;
  try {
    if (!reducedMotion.matches && typeof card.animate === 'function') {
      stack.classList.add('is-shuffling');
      const outgoing = card.animate([
        { opacity: 1, transform: 'translateX(0) rotate(0)' },
        { opacity: 0, transform: 'translateX(-42px) rotate(-5deg)' },
      ], { duration: 180, easing: 'ease-in', fill: 'forwards' });
      await outgoing.finished;
      setFlipped(false);
      showAesthetic(aesthetics[next]);
      current = next;
      outgoing.cancel();
      await card.animate([
        { opacity: 0, transform: 'translateX(40px) rotate(4deg)' },
        { opacity: 1, transform: 'translateX(0) rotate(0)' },
      ], { duration: 260, easing: 'ease-out' }).finished;
    } else {
      setFlipped(false);
      showAesthetic(aesthetics[next]);
      current = next;
    }
  } finally {
    stack.classList.remove('is-shuffling');
    shuffling = false;
  }
});

async function loadAesthetics() {
  try {
    const response = await fetch('./aesthetics.json');
    if (!response.ok) throw Error('Could not load aesthetics.');
    const entries = await response.json();
    if (!Array.isArray(entries)) throw Error('Expected a list of aesthetics.');
    aesthetics = entries.filter(entry => entry &&
      ['name', 'imagePath', 'description', 'origin', 'era'].every(key =>
        typeof entry[key] === 'string' && entry[key].trim()) &&
      webUrl(entry.imagePath) && Array.isArray(entry.tags) && entry.tags.every(tag => typeof tag === 'string'));
    if (!aesthetics.length) throw Error('No valid aesthetic entries.');
    showAesthetic(aesthetics[0]);
    front.disabled = false;
    flip.disabled = false;
    shuffle.disabled = aesthetics.length < 2;
  } catch (error) {
    console.error('Could not load aesthetic discovery cards.', error);
    aestheticStatus.textContent = 'Aesthetic cards could not load. Please refresh to try again.';
  }
}

loadAesthetics();
