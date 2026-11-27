// flow.js - per-site flowchart planner. Add shapes, drag, link, and edit properties.

const FLOW_W = 1400;
const FLOW_H = 700;

const flowUI = {
  selNode: null,     // id of the selected shape
  selEdge: null,     // id of the selected link
  linkMode: false,   // true while "Link shapes" is on
  linkFrom: null,    // first shape clicked in link mode
  drag: null         // current drag state
};

function renderFlowPage(view) {
  const site = currentSite();
  view.innerHTML = `
    <section class="page-head">
      <div>
        <h1 style="margin:0">Site flowchart</h1>
        <p class="muted" style="margin:4px 0 0">Each client site has its own workflow.</p>
      </div>
      <label class="who">Site
        <select id="flowSiteSelect">
          ${sites().map(s => `<option value="${esc(s.id)}" ${s.id === site?.id ? 'selected' : ''}>${esc(s.name)} · ${esc(s.client)}</option>`).join('')}
        </select>
      </label>
    </section>
    <section class="card toolbar">
      <div class="tools flow-copy-tools">
        <label>Copy flowchart from
          <select id="flowCopySource" ${sites().length < 2 ? 'disabled' : ''}>
            ${sites().filter(s => s.id !== site?.id).map(s => `<option value="${esc(s.id)}">${esc(s.name)} · ${esc(s.client)}</option>`).join('')}
          </select>
        </label>
        <button class="btn ghost" id="copyFlowBtn" type="button" ${sites().length < 2 ? 'disabled' : ''}>Copy flowchart</button>
        <span class="muted">Copies shapes and links only. Steps become unassigned and reset to To do with no due dates.</span>
      </div>
      <div class="palette">
        ${SHAPE_TYPES.map(t =>
          `<button class="btn" data-add="${t}" title="Add a ${SHAPE_LABELS[t]} shape">${SHAPE_ICONS[t]} ${SHAPE_LABELS[t]}</button>`
        ).join('')}
      </div>
      <div class="tools">
        <button class="btn ghost" id="btnLink">Link shapes</button>
        <button class="btn ghost" id="btnDelete">Delete selected</button>
        <span class="hint" id="flowHint"></span>
      </div>
    </section>

    <section class="flow-layout">
      <div class="card canvas-wrap">
        <svg id="flowSvg" width="${FLOW_W}" height="${FLOW_H}" viewBox="0 0 ${FLOW_W} ${FLOW_H}"></svg>
      </div>
      <aside class="card props" id="props"></aside>
    </section>`;

  const svg = document.getElementById('flowSvg');
  document.getElementById('flowSiteSelect').onchange = e => {
    Store.data.activeSiteId = e.target.value;
    Store.save();
    flowUI.selNode = null;
    flowUI.selEdge = null;
    flowUI.linkMode = false;
    flowUI.linkFrom = null;
    flowUI.drag = null;
    renderFlowPage(view);
  };
  document.getElementById('copyFlowBtn').onclick = () => copyFlowchartFrom(document.getElementById('flowCopySource').value, view);
  svg.addEventListener('pointerdown', onPointerDown);
  svg.addEventListener('pointermove', onPointerMove);
  svg.addEventListener('pointerup', onPointerUp);
  svg.addEventListener('pointercancel', () => { flowUI.drag = null; });

  document.querySelectorAll('[data-add]').forEach(btn => {
    btn.onclick = () => addNode(btn.dataset.add);
  });
  document.getElementById('btnLink').onclick = () => {
    flowUI.linkMode = !flowUI.linkMode;
    flowUI.linkFrom = null;
    updateToolbar();
    drawFlow();
  };
  document.getElementById('btnDelete').onclick = deleteSelected;

  updateToolbar();
  drawFlow();
  drawProps();
}

function copyFlowchartFrom(sourceSiteId, view) {
  const destination = currentSite();
  const source = sites().find(s => s.id === sourceSiteId);
  if (!source || !destination || source.id === destination.id) return;
  if (!source.flow.nodes.length) return toast('The selected site has no flowchart to copy.');
  const message = `Replace the flowchart for "${destination.name}" with the structure from "${source.name}"?\n\nOnly shapes and links will be copied. Existing assignments, progress, and due dates on the selected site will be cleared.`;
  if (!window.confirm(message)) return;

  const ids = new Map();
  const incoming = new Set(source.flow.edges.map(edge => edge.to));
  const nodes = source.flow.nodes.map(node => {
    const id = uid('n');
    ids.set(node.id, id);
    const isStart = node.type === 'terminal' && !incoming.has(node.id);
    return {
      id, type: node.type, label: node.label, x: node.x, y: node.y,
      assignee: null, status: isStart ? 'done' : 'todo', deadline: '',
      startedAt: null, doneAt: isStart ? new Date().toISOString() : null
    };
  });
  const edges = source.flow.edges
    .filter(edge => ids.has(edge.from) && ids.has(edge.to))
    .map(edge => ({ id: uid('e'), from: ids.get(edge.from), to: ids.get(edge.to) }));

  destination.flow = { nodes, edges };
  Store.save();
  logActivity(`${curProfile().name} copied the flowchart from ${source.name} to ${destination.name}`);
  flowUI.selNode = null;
  flowUI.selEdge = null;
  flowUI.linkMode = false;
  flowUI.linkFrom = null;
  flowUI.drag = null;
  toast(`Flowchart copied to ${destination.name}.`);
  renderFlowPage(view);
}

function updateToolbar() {
  const btn = document.getElementById('btnLink');
  if (btn) {
    btn.classList.toggle('active', flowUI.linkMode);
    btn.textContent = flowUI.linkMode ? 'Linking... (Esc to stop)' : 'Link shapes';
  }
  const hint = document.getElementById('flowHint');
  if (hint) {
    hint.textContent = flowUI.linkMode
      ? (flowUI.linkFrom ? 'Now click the shape this one leads to.' : 'Click the shape where the link starts.')
      : 'Click a shape to edit it. Drag to move. Click a line to select it.';
  }
}

function addNode(type) {
  const flow = currentFlow();
  const k = flow.nodes.length;
  const s = SIZES[type];
  const node = {
    id: uid('n'),
    type,
    label: SHAPE_LABELS[type],
    x: clamp(60 + (k % 6) * 200, 0, FLOW_W - s.w),
    y: clamp(60 + (Math.floor(k / 6) % 4) * 150, 0, FLOW_H - s.h),
    assignee: null,
    status: 'todo',
    deadline: '',
    startedAt: null,
    doneAt: null
  };
  flow.nodes.push(node);
  flowUI.selNode = node.id;
  flowUI.selEdge = null;
  Store.save();
  drawFlow();
  drawProps();
}

function addEdge(from, to) {
  const flow = currentFlow();
  if (flow.edges.some(e => e.from === from && e.to === to)) return toast('Those two shapes are already linked.');
  flow.edges.push({ id: uid('e'), from, to });
  Store.save();
}

function deleteSelected() {
  const flow = currentFlow();
  if (flowUI.selNode) {
    flow.nodes = flow.nodes.filter(n => n.id !== flowUI.selNode);
    flow.edges = flow.edges.filter(e => e.from !== flowUI.selNode && e.to !== flowUI.selNode);
  } else if (flowUI.selEdge) {
    flow.edges = flow.edges.filter(e => e.id !== flowUI.selEdge);
  } else {
    return toast('Select a shape or a line first.');
  }
  flowUI.selNode = null;
  flowUI.selEdge = null;
  Store.save();
  drawFlow();
  drawProps();
}

// Keyboard shortcuts for the flow page (registered once in app.js).
function onFlowKey(e) {
  if (!document.getElementById('flowSvg')) return;
  if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
  if (e.key === 'Escape') {
    flowUI.linkMode = false;
    flowUI.linkFrom = null;
    updateToolbar();
    drawFlow();
  }
  if (e.key === 'Delete' || e.key === 'Backspace') deleteSelected();
}

// ---------- pointer handling ----------

function svgPoint(e) {
  const svg = document.getElementById('flowSvg');
  const pt = svg.createSVGPoint();
  pt.x = e.clientX;
  pt.y = e.clientY;
  return pt.matrixTransform(svg.getScreenCTM().inverse());
}

function onPointerDown(e) {
  const nodeEl = e.target.closest('.node');
  const edgeEl = e.target.closest('.edge');
  if (nodeEl) {
    const n = nodeById(nodeEl.dataset.id);
    const p = svgPoint(e);
    flowUI.drag = { id: n.id, dx: p.x - n.x, dy: p.y - n.y, sx: e.clientX, sy: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  } else if (edgeEl) {
    flowUI.selEdge = edgeEl.dataset.edge;
    flowUI.selNode = null;
    drawFlow();
    drawProps();
  } else if (!flowUI.linkMode) {
    flowUI.selNode = null;
    flowUI.selEdge = null;
    drawFlow();
    drawProps();
  }
}

function onPointerMove(e) {
  const d = flowUI.drag;
  if (!d) return;
  if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 4) return;
  d.moved = true;
  const n = nodeById(d.id);
  const s = SIZES[n.type];
  const p = svgPoint(e);
  n.x = clamp(p.x - d.dx, 0, FLOW_W - s.w);
  n.y = clamp(p.y - d.dy, 0, FLOW_H - s.h);
  drawFlow();
}

function onPointerUp(e) {
  const d = flowUI.drag;
  flowUI.drag = null;
  if (!d) return;

  if (d.moved) {       // it was a drag: save the new position
    Store.save();
    return;
  }

  // It was a click on a shape.
  if (flowUI.linkMode) {
    if (!flowUI.linkFrom) {
      flowUI.linkFrom = d.id;
    } else {
      if (flowUI.linkFrom !== d.id) addEdge(flowUI.linkFrom, d.id);
      flowUI.linkFrom = null;
    }
    updateToolbar();
    drawFlow();
    return;
  }

  flowUI.selNode = d.id;
  flowUI.selEdge = null;
  drawFlow();
  drawProps();
}

// ---------- drawing ----------

function drawFlow() {
  const svg = document.getElementById('flowSvg');
  if (!svg) return;
  const { nodes, edges } = currentFlow();
  const byId = Object.fromEntries(nodes.map(n => [n.id, n]));

  const defs = `<defs>
    <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto">
      <path d="M0,0 L10,5 L0,10 z" fill="#111111"/>
    </marker>
  </defs>`;

  const edgeSvg = edges.map(e => {
    const a = byId[e.from], b = byId[e.to];
    if (!a || !b) return '';
    const ca = center(a), cb = center(b);
    const p1 = anchor(a, cb.x, cb.y);
    const p2 = anchor(b, ca.x, ca.y);
    const sel = flowUI.selEdge === e.id ? ' sel' : '';
    return `<g class="edge${sel}" data-edge="${e.id}">
      <line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" marker-end="url(#arrow)"/>
      <line class="hit" x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}"/>
    </g>`;
  }).join('');

  const nodeSvg = nodes.map(n => {
    const s = SIZES[n.type];
    const cls = ['node', n.status,
      flowUI.selNode === n.id ? 'selected' : '',
      flowUI.linkFrom === n.id ? 'linking' : ''].join(' ');
    const label = n.type === 'connector' ? '' :
      `<text class="label" x="${s.w / 2}" y="${s.h / 2}" text-anchor="middle" dominant-baseline="middle">${esc(clip(n.label, 14))}</text>`;
    const who = n.assignee ?
      `<text class="assignee" x="${s.w / 2}" y="${s.h + 16}" text-anchor="middle">@${esc(profileName(n.assignee))}</text>` : '';
    return `<g class="${cls}" data-id="${n.id}" transform="translate(${n.x},${n.y})">
      <title>${esc(n.label)}</title>
      ${shapeMarkup(n.type, s.w, s.h)}
      ${label}${who}
    </g>`;
  }).join('');

  svg.innerHTML = defs + edgeSvg + nodeSvg;
}

function clip(text, max) {
  const s = String(text || '');
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

function drawProps() {
  const box = document.getElementById('props');
  if (!box) return;

  if (flowUI.selNode) {
    const n = nodeById(flowUI.selNode);
    if (!n) { flowUI.selNode = null; return drawProps(); }
    const waits = predecessors(n.id).map(p => p.label).join(', ') || 'Nothing (this is a starting step)';

    box.innerHTML = `
      <h3 class="section-title">Edit shape</h3>
      <label>Label <input id="pLabel" value="${esc(n.label)}"></label>
      <label>Shape
        <select id="pType">
          ${SHAPE_TYPES.map(t => `<option value="${t}" ${t === n.type ? 'selected' : ''}>${SHAPE_LABELS[t]}</option>`).join('')}
        </select>
      </label>
      <label>Assigned to
        <select id="pAssignee">
          <option value="">Unassigned</option>
          ${Store.data.profiles.map(p => `<option value="${p.id}" ${p.id === n.assignee ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
        </select>
      </label>
      <label>Status
        <select id="pStatus">
          ${Object.entries(STATUS_LABELS).map(([k, v]) => `<option value="${k}" ${k === n.status ? 'selected' : ''}>${v}</option>`).join('')}
        </select>
      </label>
      <label>Deadline <input id="pDeadline" type="datetime-local" value="${esc(n.deadline)}"></label>
      <p class="muted">Waits on: ${esc(waits)}</p>
      <p class="muted">Changing the status here overrides the normal order. Use it to correct mistakes.</p>`;

    document.getElementById('pLabel').onchange = e => {
      n.label = e.target.value.trim() || n.label;
      Store.save(); drawFlow(); drawProps();
    };
    document.getElementById('pType').onchange = e => {
      n.type = e.target.value;
      const s = SIZES[n.type];
      n.x = clamp(n.x, 0, FLOW_W - s.w);
      n.y = clamp(n.y, 0, FLOW_H - s.h);
      Store.save(); drawFlow(); drawProps();
    };
    document.getElementById('pAssignee').onchange = e => {
      switchTaskOwner(n, e.target.value || null);
      drawFlow(); drawProps();
    };
    document.getElementById('pStatus').onchange = e => {
      setStatus(n, e.target.value);
      drawFlow(); drawProps();
    };
    document.getElementById('pDeadline').onchange = e => {
      n.deadline = e.target.value;
      Store.save(); drawProps();
    };
    return;
  }

  if (flowUI.selEdge) {
    const ed = currentFlow().edges.find(x => x.id === flowUI.selEdge);
    if (!ed) { flowUI.selEdge = null; return drawProps(); }
    box.innerHTML = `
      <h3 class="section-title">Link</h3>
      <p>${esc(nodeById(ed.from)?.label)} &rarr; ${esc(nodeById(ed.to)?.label)}</p>
      <button class="btn ghost" id="pDelEdge">Remove link</button>`;
    document.getElementById('pDelEdge').onclick = deleteSelected;
    return;
  }

  box.innerHTML = `
    <h3 class="section-title">How to use</h3>
    <p class="muted">1. Add shapes from the buttons above.</p>
    <p class="muted">2. Click a shape to set its label, assignee, status and deadline.</p>
    <p class="muted">3. Press <b>Link shapes</b>, then click two shapes to connect them.</p>
    <p class="muted">Each assigned shape is a task. A step unlocks when every step before it is done.</p>`;
}
