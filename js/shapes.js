// shapes.js - flowchart symbols, following standard flowchart notation.

const SIZES = {
  terminal:   { w: 90,  h: 90 },  // start / end (circle)
  process:    { w: 130, h: 70 },  // process (square box)
  decision:   { w: 130, h: 90 },  // decision (diamond)
  io:         { w: 150, h: 64 },  // input / output (parallelogram)
  subprocess: { w: 140, h: 70 },  // predefined sub-process (box with side bars)
  connector:  { w: 36,  h: 36 }   // on-page connector (small circle)
};

const SHAPE_TYPES = Object.keys(SIZES);

const SHAPE_LABELS = {
  terminal: 'Start / End',
  process: 'Process',
  decision: 'Decision',
  io: 'Input / Output',
  subprocess: 'Sub-process',
  connector: 'Connector'
};

const SHAPE_ICONS = {
  terminal: '○',
  process: '□',
  decision: '◇',
  io: '▱',
  subprocess: '▭',
  connector: '●'
};

// SVG markup for one shape, drawn from (0,0) to (w,h). Colours come from CSS classes.
function shapeMarkup(type, w, h) {
  const skew = 22;
  switch (type) {
    case 'terminal':
    case 'connector':
      return `<ellipse class="shape" cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}"/>`;
    case 'decision':
      return `<polygon class="shape" points="${w / 2},0 ${w},${h / 2} ${w / 2},${h} 0,${h / 2}"/>`;
    case 'io':
      return `<polygon class="shape" points="${skew},0 ${w},0 ${w - skew},${h} 0,${h}"/>`;
    case 'subprocess':
      return `<rect class="shape" width="${w}" height="${h}" rx="4"/>
        <line class="shape-detail" x1="14" y1="0" x2="14" y2="${h}"/>
        <line class="shape-detail" x1="${w - 14}" y1="0" x2="${w - 14}" y2="${h}"/>`;
    default:
      return `<rect class="shape" width="${w}" height="${h}" rx="6"/>`;
  }
}

function center(node) {
  const s = SIZES[node.type];
  return { x: node.x + s.w / 2, y: node.y + s.h / 2 };
}

// Point on a node's outline where a line toward (tx, ty) leaves it.
// Arrows then stop at the real edge of the shape, not inside it.
function anchor(node, tx, ty) {
  const s = SIZES[node.type];
  const c = center(node);
  const dx = tx - c.x, dy = ty - c.y;
  if (dx === 0 && dy === 0) return c;
  const hw = s.w / 2, hh = s.h / 2;
  let t;
  if (node.type === 'terminal' || node.type === 'connector') {
    t = 1 / Math.sqrt((dx * dx) / (hw * hw) + (dy * dy) / (hh * hh));
  } else if (node.type === 'decision') {
    t = 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh);
  } else {
    const tx2 = Math.abs(dx) > 0 ? hw / Math.abs(dx) : Infinity;
    const ty2 = Math.abs(dy) > 0 ? hh / Math.abs(dy) : Infinity;
    t = Math.min(tx2, ty2);
  }
  return { x: c.x + dx * t, y: c.y + dy * t };
}
