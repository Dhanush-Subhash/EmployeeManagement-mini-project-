// dashboard.js - progress overview. Admins see the whole team; employees see their own numbers.

function renderDashboard(view) {
  const admin = isAdmin();
  const me = curProfile();
  const all = tasks();
  const scope = admin ? all : all.filter(n => n.assignee === me.id);
  const now = Date.now();

  const isOverdue = n => n.status !== 'done' && n.deadline && new Date(n.deadline) < now;
  const total = scope.length;
  const done = scope.filter(n => n.status === 'done').length;
  const doing = scope.filter(n => n.status === 'doing').length;
  const ready = scope.filter(n => n.status !== 'done' && isReady(n)).length;
  const overdue = scope.filter(isOverdue).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const visible = visibleSites();
  const activeSites = visible.filter(site => site.flow.nodes.some(n => n.assignee && n.status !== 'done')).length;

  // Team table (admin) or just you (employee)
  const people = admin
    ? Store.data.profiles.filter(p => all.some(n => n.assignee === p.id))
    : [me];

  const teamRows = people.map(p => {
    const mine = all.filter(n => n.assignee === p.id);
    const d = mine.filter(n => n.status === 'done').length;
    const r = mine.filter(n => n.status !== 'done' && isReady(n)).length;
    const od = mine.filter(isOverdue).length;
    const pc = mine.length ? Math.round((d / mine.length) * 100) : 0;
    return `
      <tr>
        <td><b>${esc(p.name)}</b> <span class="role ${p.role}">${p.role}</span></td>
        <td>${d} / ${mine.length}</td>
        <td style="min-width:140px"><div class="bar"><span style="width:${pc}%"></span></div></td>
        <td>${r}</td>
        <td>${od ? `<span class="badge late">${od}</span>` : '0'}</td>
      </tr>`;
  }).join('') || `<tr><td colspan="5" class="muted">No assigned steps yet.</td></tr>`;

  const nextList = scope.filter(n => n.status !== 'done' && isReady(n))
    .sort((a, b) => (a.deadline ? new Date(a.deadline).getTime() : Infinity) - (b.deadline ? new Date(b.deadline).getTime() : Infinity));
  const nextHtml = nextList.length
    ? `<ul class="next-list" style="margin:0;padding-left:18px">
        ${nextList.map(n => `<li><b>${esc(n.label)}</b> <span class="muted">${esc(taskSiteName(n))} &middot; ${esc(profileName(n.assignee))} &middot; ${esc(fmtDate(n.deadline))}</span></li>`).join('')}
       </ul>`
    : `<div class="empty">No steps ready right now.</div>`;

  const upcoming = scope
    .filter(n => n.status !== 'done' && n.deadline)
    .sort((a, b) => new Date(a.deadline) - new Date(b.deadline))
    .slice(0, 6);
  const upcomingRows = upcoming.map(n => {
    const tl = timeLeft(n.deadline);
    return `<tr>
      <td>${esc(n.label)}</td>
      <td>${esc(taskSiteName(n))}</td>
      <td>${esc(profileName(n.assignee))}</td>
      <td>${esc(fmtDate(n.deadline))}</td>
      <td><span class="badge ${tl.late ? 'late' : ''}">${esc(tl.text)}</span></td>
    </tr>`;
  }).join('') || `<tr><td colspan="5" class="muted">No open deadlines.</td></tr>`;

  const recent = scope
    .filter(n => n.doneAt)
    .sort((a, b) => new Date(b.doneAt) - new Date(a.doneAt))
    .slice(0, 5);
  const recentHtml = recent.length
    ? `<ul style="margin:0;padding-left:18px">
        ${recent.map(n => `<li><b>${esc(n.label)}</b> <span class="muted">at ${esc(taskSiteName(n))}, by ${esc(profileName(n.assignee))} &middot; ${esc(fmtDate(n.doneAt))}</span></li>`).join('')}
       </ul>`
    : `<div class="empty">Nothing completed yet.</div>`;

  view.innerHTML = `
    <section class="page-head">
      <div>
        <h1 style="margin:0">Dashboard</h1>
        <p class="muted" style="margin:4px 0 0">
          Hi ${esc(me.name)}. ${admin ? 'Here is where the whole team stands.' : 'Here is what is on your plate.'}
        </p>
      </div>
    </section>

    <section class="grid stats">
      <div class="card stat"><div class="num">${total}</div><div class="lbl">Total steps</div></div>
      <div class="card stat"><div class="num">${done}</div><div class="lbl">Done</div></div>
      <div class="card stat"><div class="num">${doing}</div><div class="lbl">In progress</div></div>
      <div class="card stat"><div class="num">${ready}</div><div class="lbl">Ready now</div></div>
      <div class="card stat"><div class="num">${overdue}</div><div class="lbl">Overdue</div></div>
      <div class="card stat"><div class="num">${activeSites}</div><div class="lbl">Active sites</div></div>
    </section>

    <section class="card">
      <h3 class="section-title">Overall progress: ${pct}%</h3>
      <div class="bar"><span style="width:${pct}%"></span></div>
    </section>

    <section class="grid two">
      <div class="card">
        <h3 class="section-title">${admin ? 'Team' : 'You'}</h3>
        <table>
          <thead><tr><th>Name</th><th>Done</th><th>Progress</th><th>Ready</th><th>Overdue</th></tr></thead>
          <tbody>${teamRows}</tbody>
        </table>
      </div>
      <div class="card">
        <h3 class="section-title">Next up</h3>
        ${nextHtml}
      </div>
    </section>

    <section class="card">
        <h3 class="section-title">Upcoming deadlines</h3>
        <table>
          <thead><tr><th>Work</th><th>Site</th><th>Owner</th><th>Due</th><th>Time left</th></tr></thead>
          <tbody>${upcomingRows}</tbody>
        </table>
    </section>

    <section class="grid two">
      <div class="card">
        <h3 class="section-title">Site progress</h3>
        ${visible.length ? `<div class="dashboard-sites">${visible.map(site => {
          const work = site.flow.nodes.filter(n => n.assignee);
          const complete = work.filter(n => n.status === 'done').length;
          const percent = work.length ? Math.round(complete / work.length * 100) : 0;
          const next = work.filter(n => n.status !== 'done').sort((a, b) => Number(isReady(b)) - Number(isReady(a)) || (a.deadline ? new Date(a.deadline).getTime() : Infinity) - (b.deadline ? new Date(b.deadline).getTime() : Infinity))[0];
          return `<div class="dashboard-site"><div><b>${esc(site.name)}</b><span class="muted">${esc(site.client)}</span></div><div class="bar"><span style="width:${percent}%"></span></div><span class="muted">${next ? `Next: ${esc(next.label)} · ${esc(profileName(next.assignee))} · ${esc(fmtDate(next.deadline))}` : 'All work complete'}</span></div>`;
        }).join('')}</div>` : '<div class="empty">No sites assigned yet.</div>'}
      </div>
      <div class="card">
        <h3 class="section-title">Recently completed</h3>
        ${recentHtml}
      </div>
    </section>
    ${curProfile().role === 'admin' ? dashboardSwitches() : ''}`;
}

function dashboardSwitches() {
  const rows = Store.data.reassignmentLog.slice(0, 8).map(entry => {
    const site = sites().find(s => s.id === entry.siteId);
    return `<tr>
      <td>${esc(profileName(entry.actorId))}</td>
      <td>${esc(new Date(entry.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }))}</td>
      <td>${esc(entry.task)} <span class="muted">· ${esc(site ? `${site.name} (${site.client})` : 'Removed site')}</span></td>
      <td>${esc(profileName(entry.previousOwnerId))} → ${esc(profileName(entry.newOwnerId))}</td>
      <td>${esc(fmtDate(entry.dueAt))}</td>
    </tr>`;
  }).join('');
  return `<section class="card"><h3 class="section-title">Job switch log</h3>
    ${rows ? `<table><thead><tr><th>Switched by</th><th>Switch time</th><th>Work</th><th>Owner change</th><th>Job due</th></tr></thead><tbody>${rows}</tbody></table>` : '<div class="empty">No job switches yet.</div>'}
  </section>`;
}
