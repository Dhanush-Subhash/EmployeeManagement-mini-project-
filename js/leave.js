// leave.js - check in and out, leave requests, and approvals.

const LEAVE_TYPES = ['Annual', 'Sick', 'Unpaid'];

function daysBetween(from, to) {
  return Math.round((new Date(to) - new Date(from)) / 864e5) + 1;
}

// Annual days left this year, from approved annual leave.
function annualLeft(personId) {
  const year = today().slice(0, 4);
  const used = Store.data.leaves
    .filter(l => l.personId === personId && l.status === 'approved' && l.type === 'Annual' && l.from.startsWith(year))
    .reduce((n, l) => n + l.days, 0);
  return Store.data.settings.annualLeave - used;
}

// Admin and HR approve anyone's leave. Managers approve their direct reports.
function canApprove(l) {
  const me = curProfile();
  const who = Store.data.profiles.find(p => p.id === l.personId);
  if (l.status !== 'pending' || l.personId === me.id) return false;
  return ['admin', 'hr'].includes(me.role) || (me.role === 'manager' && who?.managerId === me.id);
}

function leaveRow(l, decide = false) {
  return `
    <div class="task">
      <div>
        <b>${esc(profileName(l.personId))}</b> &middot; ${l.type} &middot; ${l.days} day(s)
        <div class="muted">${esc(l.from)} to ${esc(l.to)}${l.reason ? ' &middot; ' + esc(l.reason) : ''}</div>
      </div>
      <div class="actions">
        <span class="badge ${l.status === 'approved' ? 'done' : ''}">${l.status}</span>
        ${decide ? `
          <button class="btn small" data-decide="${l.id}" data-act="approve">Approve</button>
          <button class="btn small ghost" data-decide="${l.id}" data-act="reject">Reject</button>` : ''}
      </div>
    </div>`;
}

function renderLeave(view) {
  const me = curProfile();
  const d = Store.data;
  const record = d.attendance.find(a => a.personId === me.id && a.date === today());
  const approvals = d.leaves.filter(canApprove);
  const mine = d.leaves.filter(l => l.personId === me.id).reverse();
  const todays = d.attendance.filter(a => a.date === today());

  view.innerHTML = `
    <section class="grid two">
      <div class="card">
        <h3 class="section-title">Attendance today</h3>
        <p>${record ? `In at <b>${record.in}</b>${record.out ? `, out at <b>${record.out}</b>` : ''}` : 'Not checked in yet.'}</p>
        <div class="actions">
          <button class="btn" data-att="in" ${record ? 'disabled' : ''}>Check in</button>
          <button class="btn ghost" data-att="out" ${!record || record.out ? 'disabled' : ''}>Check out</button>
        </div>
      </div>
      <div class="card">
        <h3 class="section-title">Annual leave</h3>
        <p><b>${annualLeft(me.id)}</b> of ${d.settings.annualLeave} days left this year.</p>
      </div>
    </section>

    <section class="grid two">
      <div class="card">
        <h3 class="section-title">Request leave</h3>
        <form id="leaveForm" class="form-grid">
          <label>Type <select name="type">${LEAVE_TYPES.map(t => `<option>${t}</option>`).join('')}</select></label>
          <label>From <input type="date" name="from" required></label>
          <label>To <input type="date" name="to" required></label>
          <label>Reason <input name="reason"></label>
          <div class="actions"><button class="btn" type="submit">Submit request</button></div>
        </form>
      </div>
      <div class="card">
        <h3 class="section-title">My requests</h3>
        ${mine.length ? mine.map(l => leaveRow(l)).join('') : '<div class="empty">No requests yet.</div>'}
      </div>
    </section>

    ${approvals.length ? `
      <section class="card">
        <h3 class="section-title">Waiting for your approval</h3>
        ${approvals.map(l => leaveRow(l, true)).join('')}
      </section>` : ''}

    ${isAdmin() ? `
      <section class="card">
        <h3 class="section-title">Attendance today (${today()})</h3>
        <table>
          <thead><tr><th>Name</th><th>In</th><th>Out</th></tr></thead>
          <tbody>${d.profiles.map(p => {
            const a = todays.find(x => x.personId === p.id);
            return `<tr><td>${esc(p.name)}</td><td>${a ? a.in : '<span class="badge">Absent</span>'}</td><td>${a?.out || '-'}</td></tr>`;
          }).join('')}</tbody>
        </table>
      </section>` : ''}`;

  document.getElementById('leaveForm').onsubmit = e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const from = f.get('from'), to = f.get('to'), type = f.get('type');
    if (!from || !to || to < from) return toast('Pick a valid date range.');
    const days = daysBetween(from, to);
    if (type === 'Annual' && days > annualLeft(me.id)) return toast(`Only ${annualLeft(me.id)} annual days left.`);
    d.leaves.push({ id: uid('l'), personId: me.id, type, from, to, days, reason: f.get('reason'), status: 'pending' });
    Store.save();
    logActivity(`${me.name} requested ${days} day(s) of ${type} leave`);
    toast('Leave request sent.');
    renderLeave(view);
  };

  view.onclick = e => {
    const att = e.target.closest('[data-att]');
    const dec = e.target.closest('[data-decide]');
    if (att) {
      if (att.dataset.att === 'in') {
        d.attendance.push({ id: uid('a'), personId: me.id, date: today(), in: nowTime(), out: '' });
      } else if (record) {
        record.out = nowTime();
      }
      Store.save();
      renderLeave(view);
    }
    if (dec) {
      const l = d.leaves.find(x => x.id === dec.dataset.decide);
      if (!l || !canApprove(l)) return;
      l.status = dec.dataset.act === 'approve' ? 'approved' : 'rejected';
      l.decidedBy = me.id;
      Store.save();
      logActivity(`${me.name} ${l.status} ${profileName(l.personId)}'s leave`);
      renderLeave(view);
    }
  };
}
