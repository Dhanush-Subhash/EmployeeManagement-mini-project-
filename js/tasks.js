// tasks.js - the work queue. Employees see their own steps; admins see everyone's and can filter.

let taskFilter = '';

function renderTasks(view) {
  const admin = isAdmin();
  const me = curProfile();
  if (!admin) taskFilter = me.id;

  const list = tasks().filter(n => !taskFilter || n.assignee === taskFilter);
  const next = list.filter(n => n.status !== 'done' && isReady(n));
  const waiting = list.filter(n => n.status !== 'done' && !isReady(n));
  const done = list.filter(n => n.status === 'done');

  view.innerHTML = `
    <section class="page-head">
      <div>
        <h1 style="margin:0">${admin ? 'All work' : 'My work'}</h1>
        <p class="muted" style="margin:4px 0 0">Steps unlock in order. Start a step when it is your turn and mark it done when it is finished.</p>
      </div>
      ${admin ? `
        <label class="who">Show
          <select id="taskFilter">
            <option value="">Everyone</option>
            ${Store.data.profiles.map(p => `<option value="${p.id}" ${p.id === taskFilter ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
          </select>
        </label>` : ''}
    </section>

    <section class="card">
      <h3 class="section-title">Next up <span class="muted">(${next.length})</span></h3>
      ${next.length ? taskList(next, true) : `<div class="empty">Nothing to do right now.</div>`}
    </section>

    <section class="card">
      <h3 class="section-title">Waiting for earlier steps <span class="muted">(${waiting.length})</span></h3>
      ${waiting.length ? taskList(waiting, false) : `<div class="empty">No blocked steps.</div>`}
    </section>

    <section class="card">
      <h3 class="section-title">Completed <span class="muted">(${done.length})</span></h3>
      ${done.length ? taskList(done, false) : `<div class="empty">No completed steps yet.</div>`}
    </section>`;

  view.onclick = e => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const n = nodeById(btn.dataset.id);
    if (!n) return;
    if (btn.dataset.act === 'start') startTask(n);
    else finishTask(n);
    renderTasks(view);
  };

  const filter = document.getElementById('taskFilter');
  if (filter) {
    filter.onchange = () => {
      taskFilter = filter.value;
      renderTasks(view);
    };
  }
}

function taskList(list, showActions) {
  const admin = isAdmin();
  const me = curProfile();
  return `<div class="task-list">
    ${list.map(n => {
      const tl = n.status === 'done' ? null : timeLeft(n.deadline);
      const ready = isReady(n) && n.status !== 'done';
      const canAct = admin || n.assignee === me.id;
      const waitingOn = predecessors(n.id).filter(p => p.status !== 'done').map(p => p.label);
      const buttons = n.status === 'todo'
        ? `<button class="btn small" data-act="start" data-id="${n.id}">Start</button>`
        : `<button class="btn small" data-act="done" data-id="${n.id}">Mark done</button>`;
      return `
        <div class="task ${ready ? 'next' : ''}">
          <div>
            <div style="font-weight:800">${esc(n.label)}</div>
            <div class="muted">
              ${esc(taskSiteName(n))} &middot; ${esc(profileName(n.assignee))} &middot; ${esc(fmtDate(n.deadline))}
              ${tl ? ` &middot; <span class="badge ${tl.late ? 'late' : ''}">${esc(tl.text)}</span>` : ''}
            </div>
            ${waitingOn.length ? `<div class="muted">Waiting on: ${esc(waitingOn.join(', '))}</div>` : ''}
          </div>
          <div class="actions">
            <span class="badge ${n.status}">${STATUS_LABELS[n.status]}</span>
            ${showActions && canAct ? buttons : ''}
          </div>
        </div>`;
    }).join('')}
  </div>`;
}
