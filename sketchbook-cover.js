export function geometricCover(seed) {
  const svgNamespace = 'http://www.w3.org/2000/svg';
  function element(tag, attributes) {
    const node = document.createElementNS(svgNamespace, tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    return node;
  }

  // A saved seed reproduces the same shapes on every device.
  let state = seed;
  function random(min, max) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return min + (state / 2 ** 32) * (max - min);
  }

  const svg = element('svg', {
    viewBox: '0 0 272 419',
    'aria-hidden': 'true',
    fill: 'none',
    stroke: '#000',
    'stroke-linejoin': 'round',
  });
  const count = Math.floor(random(6, 11));

  for (let i = 0; i < count; i++) {
    const x = random(35, 237);
    const y = random(35, 384);
    const radius = random(14, 67);
    const distortion = random(0.55, 1.45);
    const transform = 'translate(' + x + ' ' + y + ') rotate(' + random(-180, 180) +
      ') skewX(' + random(-25, 25) + ')';
    const attributes = { transform, 'stroke-width': random(1, 3.2) };
    const shape = Math.floor(random(0, 3));
    if (shape === 0) {
      svg.append(element('ellipse', { ...attributes, rx: radius, ry: radius * distortion }));
    } else if (shape === 1) {
      svg.append(element('rect', {
        ...attributes, x: -radius, y: -radius * distortion, width: 2 * radius,
        height: 2 * radius * distortion, rx: random(0, 12),
      }));
    } else {
      const sides = Math.floor(random(3, 8));
      const points = Array.from({ length: sides }, (_, index) => {
        const angle = index * 2 * Math.PI / sides;
        const length = radius * random(0.65, 1.25);
        return [Math.cos(angle) * length, Math.sin(angle) * length * distortion].join(',');
      });
      svg.append(element('polygon', { ...attributes, points: points.join(' ') }));
    }
  }
  return svg;
}
