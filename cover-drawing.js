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

export function setupCoverDrawing() {
  const dialog = document.querySelector('.cover-drawing-dialog');
  const board = dialog.querySelector('.cover-drawing-board');
  const brush = dialog.querySelector('input[type="range"]');
  const size = dialog.querySelector('output');
  const status = dialog.querySelector('.cover-drawing-status');
  const undo = dialog.querySelector('[data-undo-cover]');
  const history = [];

  function updateUndo() {
    undo.disabled = history.length === 0;
  }
  let bookId;
  let applyCover;
  let drawing;
  let activeStroke;

  function updateBrushSize() {
    size.value = brush.value + ' px';
  }
  brush.addEventListener('input', updateBrushSize);

  function draw(drawing) {
    const svg = coverArtwork(drawing);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Cover drawing area');
    board.replaceChildren(svg);

    function point(event, bounds) {
      return [
        Math.round(Math.max(0, Math.min(boardWidth, (event.clientX - bounds.left) * boardWidth / bounds.width))),
        Math.round(Math.max(0, Math.min(boardHeight, (event.clientY - bounds.top) * boardHeight / bounds.height))),
      ];
    }

    svg.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || activeStroke) return;
      const bounds = svg.getBoundingClientRect();
      const stroke = {
        width: Math.max(1, Math.round(Number(brush.value) * boardWidth / bounds.width)),
        points: point(event, bounds),
      };
      history.push(null);
      updateUndo();
      drawing.push(stroke);
      activeStroke = { pointerId: event.pointerId, stroke, path: createStroke(svg, stroke) };
      svg.setPointerCapture(event.pointerId);
    });
    function extendStroke(event) {
      if (activeStroke?.pointerId !== event.pointerId) return;
      const { stroke, path } = activeStroke;
      const next = point(event, svg.getBoundingClientRect());
      if (next[0] === stroke.points.at(-2) && next[1] === stroke.points.at(-1)) return;
      stroke.points.push(...next);
      path.setAttribute('d', path.getAttribute('d').replace(/ l0\.01 0$/, '') + ' L' + next.join(' '));
    }
    svg.addEventListener('pointermove', extendStroke);
    svg.addEventListener('pointerup', event => {
      extendStroke(event);
      if (activeStroke?.pointerId === event.pointerId) activeStroke = undefined;
    });
    svg.addEventListener('lostpointercapture', event => {
      if (activeStroke?.pointerId === event.pointerId) activeStroke = undefined;
    });
  }

  dialog.querySelector('[data-clear-cover]').addEventListener('click', () => {
    if (!drawing.length) return;
    history.push(drawing);
    updateUndo();
    drawing = [];
    activeStroke = undefined;
    status.hidden = true;
    draw(drawing);
  });
  undo.addEventListener('click', () => {
    if (!history.length) return;
    const previous = history.pop();
    if (previous) drawing = previous;
    else drawing.pop();
    activeStroke = undefined;
    status.hidden = true;
    updateUndo();
    draw(drawing);
  });
  dialog.querySelector('[data-cancel-cover]').addEventListener('click', () => dialog.close());
  dialog.querySelector('[data-save-cover]').addEventListener('click', () => {
    if (!sketchbookStorage.saveCoverDrawing(bookId, drawing)) {
      status.hidden = false;
      status.textContent = 'Could not save this cover. Try a simpler drawing.';
      return;
    }
    applyCover(drawing);
    dialog.close();
  });
  dialog.addEventListener('close', () => {
    activeStroke = undefined;
    board.replaceChildren();
  });

  return (card, book) => {
    const button = card.querySelector('.cover-drawing-open');
    const front = card.querySelector('.cover-front');
    function setCover(drawing) {
      front.replaceChildren();
      if (drawing.length) front.append(coverArtwork(drawing));
      button.textContent = drawing.length ? 'Edit Cover' : '+ Add Cover';
    }

    setCover(book.coverDrawing ?? []);
    button.addEventListener('click', () => {
      const latest = sketchbookStorage.list().find(entry => entry.id === book.id);
      if (!latest) return;
      bookId = book.id;
      applyCover = setCover;
      drawing = structuredClone(latest.coverDrawing ?? []);
      history.length = 0;
      updateUndo();
      activeStroke = undefined;
      status.hidden = true;
      draw(drawing);
      dialog.showModal();
    });
  };
}
