// sites.js - client sites, recommended work order, and job reassignment.

function visibleSites() {
  const me = curProfile();
  if (isAdmin()) return sites();
  return sites().filter(site => site.flow.nodes.some(n => n.assignee === me.id));
}

function renderSites(view) {
  const canManage = isAdmin();
  const me = curProfile();
  const list = visibleSites();

  view.innerHTML = `
    <section class="page-head">
      <div>
        <h1 style="margin:0">Client sites</h1>
        <p class="muted" style="margin:4px 0 0">Recommended work is ordered by readiness first, then the nearest due time.</p>
      </div>
    </section>
    ${canManage ? `
      <section class="card">
        <h3 class="section-title">Add a client site</h3>
        <form id="newSiteForm" class="form-grid">
          <label>Client <input name="client" required maxlength="80" placeholder="Client or organization"></label>
          <label>Site name <input name="name" required maxlength="80" placeholder="Rooftop or project name"></label>
          <label>Location <input name="location" maxlength="100" placeholder="City or address"></label>
          <label>Default owner for generated stages
            <select name="owner" required>
              ${Store.data.profiles.filter(p => p.role === 'employee' || p.role === 'manager').map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}
            </select>
          </label>
          <div class="actions"><button class="btn" type="submit">Create site workflow</button></div>
        </form>
      </section>` : ''}
    <section class="site-grid">
      ${list.length ? list.map(site => siteCard(site, canManage)).join('') : '<div class="empty">No sites have work assigned to you yet.</div>'}
    </section>
    ${canManage ? reassignmentHistory() : ''}`;

  const addForm = document.getElementById('newSiteForm');
  if (addForm) addForm.onsubmit = e => {
    e.preventDefault();
    const fields = new FormData(addForm);
    createSite(fields.get('client'), fields.get('name'), fields.get('location'), fields.get('owner'));
    renderSites(view);
  };

  view.onsubmit = e => {
    const form = e.target.closest('[data-reassign-form]');
    if (!form) return;
    e.preventDefault();
    reassignSiteTask(form.dataset.reassignForm, new FormData(form).get('assignee'));
    renderSites(view);
  };
}

function siteCard(site, canManage) {
  const open = site.flow.nodes.filter(n => n.assignee && n.status !== 'done');
  const done = site.flow.nodes.filter(n => n.assignee && n.status === 'done').length;
  const pct = open.length + done ? Math.round(done / (open.length + done) * 100) : 0;
  const next = open.slice().sort((a, b) => {
    const readyDiff = Number(isReady(b)) - Number(isReady(a));
    if (readyDiff) return readyDiff;
    return (a.deadline ? new Date(a.deadline).getTime() : Infinity) - (b.deadline ? new Date(b.deadline).getTime() : Infinity);
  });
  const recommended = next[0];
  const rows = next.slice(0, 5).map(n => {
    const ready = isReady(n);
    const deadline = n.deadline ? new Date(n.deadline).getTime() : Infinity;
    const due = Number.isFinite(deadline) ? timeLeft(n.deadline) : null;
    const options = Store.data.profiles.map(p =>
      `<option value="${esc(p.id)}" ${p.id === n.assignee ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
    return `<article class="site-task ${ready ? 'site-task-ready' : ''}">
      <div class="site-task-main">
        <strong>${esc(n.label)}</strong>
        <span class="muted">${esc(profileName(n.assignee))} · ${esc(STATUS_LABELS[n.status])}</span>
        <span class="muted">Due: ${esc(fmtDate(n.deadline))}${due ? ` · <span class="badge ${due.late ? 'late' : ''}">${esc(due.text)}</span>` : ''}</span>
        ${!ready ? `<span class="muted">Waiting for: ${esc(predecessors(n.id).filter(p => p.status !== 'done').map(p => p.label).join(', '))}</span>` : ''}
      </div>
      ${canManage ? `<form class="site-reassign" data-reassign-form="${esc(n.id)}">
        <label class="muted">Change owner
          <select name="assignee" aria-label="Reassign ${esc(n.label)}">${options}</select>
        </label>
        <button class="btn small ghost" type="submit">Switch</button>
      </form>` : ''}
    </article>`;
  }).join('');

  return `<article class="card site-card">
    <div class="site-card-head">
      <div>
        <span class="badge">${esc(site.client)}</span>
        <h2>${esc(site.name)}</h2>
        <p class="muted">${esc(site.location || 'Location not set')}</p>
      </div>
      <div class="site-progress"><strong>${pct}%</strong><span class="muted">complete</span></div>
    </div>
    <div class="bar"><span style="width:${pct}%"></span></div>
    <div class="site-recommendation">
      <h3 class="section-title">Recommended next work</h3>
      ${recommended ? `<strong>${esc(recommended.label)}</strong>
        <p class="muted">${isReady(recommended) ? 'Ready to start' : 'Blocked by an earlier step'} · Owner: ${esc(profileName(recommended.assignee))} · Due ${esc(fmtDate(recommended.deadline))}${recommended.deadline ? ` · ${esc(timeLeft(recommended.deadline).text)}` : ''}</p>`
        : '<p class="muted">All assigned work is complete.</p>'}
    </div>
    <h3 class="section-title">Open schedule <span class="muted">(${open.length})</span></h3>
    ${rows ? `<div class="site-task-list">${rows}</div>` : '<div class="empty">No assigned work at this site.</div>'}
  </article>`;
}

function createSite(clientValue, nameValue, locationValue, ownerId) {
  const client = String(clientValue || '').trim();
  const name = String(nameValue || '').trim();
  const location = String(locationValue || '').trim();
  if (!client || !name || !Store.data.profiles.some(p => p.id === ownerId)) return;
  const id = uid('site');
  const due = hours => {
    const d = new Date(Date.now() + hours * 3600e3);
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  const labels = ['Start', 'Site survey', 'Design and approval', 'Panel installation', 'Electrical inspection', 'Commission system', 'End'];
  const types = ['terminal', 'process', 'process', 'process', 'process', 'process', 'terminal'];
  const nodes = labels.map((label, i) => ({
    id: uid('n'), type: types[i], label, x: 40 + i * 190, y: 190,
    assignee: i > 0 && i < labels.length - 1 ? ownerId : null,
    status: i === 0 ? 'done' : 'todo',
    deadline: i > 0 && i < labels.length - 1 ? due(24 + (i - 1) * 24) : '',
    startedAt: null, doneAt: i === 0 ? new Date().toISOString() : null
  }));
  const edges = nodes.slice(1).map((node, i) => ({ id: uid('e'), from: nodes[i].id, to: node.id }));
  const site = { id, client, name, location, createdAt: new Date().toISOString(), flow: { nodes, edges } };
  Store.data.sites.push(site);
  Store.data.activeSiteId = id;
  notifyUser(ownerId, `You were assigned the first work at ${name} for ${client}.`);
  logActivity(`${curProfile().name} created site workflow ${name} for ${client}`);
}

function reassignSiteTask(nodeId, newOwnerId) {
  if (!isAdmin()) return;
  const node = nodeById(nodeId);
  switchTaskOwner(node, newOwnerId);
}

function switchTaskOwner(node, newOwnerId) {
  const site = siteForNode(node);
  const nextOwner = Store.data.profiles.find(p => p.id === newOwnerId);
  if (!node || !site || (newOwnerId && !nextOwner) || node.assignee === newOwnerId) return;
  const previousOwnerId = node.assignee;
  const actor = curProfile();
  const at = new Date().toISOString();
  Store.data.reassignmentLog.unshift({
    id: uid('sw'), siteId: site.id, nodeId: node.id, task: node.label,
    previousOwnerId, newOwnerId, actorId: actor.id, at, dueAt: node.deadline || ''
  });
  Store.data.reassignmentLog.length = Math.min(Store.data.reassignmentLog.length, 100);
  node.assignee = newOwnerId;
  if (newOwnerId) notifyUser(newOwnerId, `You were assigned "${node.label}" at ${site.name}. Due ${fmtDate(node.deadline)}.`);
  if (previousOwnerId) notifyUser(previousOwnerId, newOwnerId
    ? `"${node.label}" at ${site.name} was reassigned to ${nextOwner.name}.`
    : `You are no longer assigned "${node.label}" at ${site.name}.`);
  logActivity(`${actor.name} switched "${node.label}" at ${site.name} from ${profileName(previousOwnerId)} to ${profileName(newOwnerId)}`);
  Store.save();
}

function reassignmentHistory() {
  const rows = Store.data.reassignmentLog.slice(0, 12).map(entry => {
    const site = sites().find(s => s.id === entry.siteId);
    return `<tr>
      <td>${esc(profileName(entry.actorId))}</td>
      <td>${esc(new Date(entry.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }))}</td>
      <td>${esc(entry.task)} <span class="muted">· ${esc(site ? `${site.name} (${site.client})` : 'Removed site')}</span></td>
      <td>${esc(profileName(entry.previousOwnerId))} → ${esc(profileName(entry.newOwnerId))}</td>
      <td>${esc(fmtDate(entry.dueAt))}</td>
    </tr>`;
  }).join('');
  return `<section class="card">
    <h2 class="section-title">Recent job switches</h2>
    ${rows ? `<table><thead><tr><th>Switched by</th><th>Switch time</th><th>Work</th><th>Owner change</th><th>Job due</th></tr></thead><tbody>${rows}</tbody></table>` : '<div class="empty">No job switches recorded yet.</div>'}
  </section>`;
}
