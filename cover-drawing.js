import { sketchbookStorage } from './sketchbook-storage.js';

const svgNamespace = 'http://www.w3.org/2000/svg';
const boardWidth = 544;
const boardHeight = 838;

function drawPath(path, points) {
  const segments = ['M' + points[0] + ' ' + points[1]];
  for (let index = 2; index < points.length; index += 2) {
    segments.push('L' + points[index] + ' ' + points[index + 1]);
  }
  if (segments.length === 1) segments.push('l0.01 0');
  path.setAttribute('d', segments.join(' '));
}

function createStroke(svg, stroke) {
  const path = document.createElementNS(svgNamespace, 'path');
  path.setAttribute('stroke-width', stroke.width);
  drawPath(path, stroke.points);
  svg.append(path);
  return path;
}

function coverArtwork(drawing = []) {
  const svg = document.createElementNS(svgNamespace, 'svg');
  svg.setAttribute('viewBox', '0 0 ' + boardWidth + ' ' + boardHeight);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', '#000');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  for (const stroke of drawing) createStroke(svg, stroke);
  return svg;
}

const coverMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
const maxCoverFileSize = 500_000;

async function coverImageFromFile(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.addEventListener('load', () => resolve(reader.result), { once: true });
      reader.addEventListener('error', () => reject(reader.error), { once: true });
      reader.readAsDataURL(file);
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function bindCoverUpload(card, book, status) {
  const button = card.querySelector('.cover-upload');
  const front = card.querySelector('.cover-front');
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = coverMimeTypes.join(',');
  input.hidden = true;
  card.append(input);

  function showCover(image, drawing = []) {
    front.replaceChildren();
    if (image) {
      const preview = document.createElement('img');
      preview.src = image;
      preview.alt = '';
      front.append(preview);
    } else if (drawing.length) {
      front.append(coverArtwork(drawing));
    }
    button.textContent = front.firstChild ? 'Change Cover' : '+ Add Cover';
  }

  showCover(book.coverImage, book.coverDrawing);
  button.addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    if (!coverMimeTypes.includes(file.type) || file.size > maxCoverFileSize) {
      status.textContent = 'Choose a JPEG, PNG, WebP, GIF, or AVIF cover up to 500 KB.';
      status.hidden = false;
      return;
    }
    button.disabled = true;
    try {
      const image = await coverImageFromFile(file);
      if (!sketchbookStorage.saveCoverImage(book.id, image)) throw Error('Sketchbook cover could not be saved.');
      showCover(image);
      status.textContent = '';
      status.hidden = true;
    } catch (error) {
      console.error('Could not upload sketchbook cover.', error);
      status.textContent = 'Could not save this cover. Check that it opens on your device, or try a smaller image.';
      status.hidden = false;
    } finally {
      button.disabled = false;
    }
  });
}
