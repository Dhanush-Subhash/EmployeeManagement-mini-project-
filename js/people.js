// people.js - employee directory, payroll (admin and HR), and My Profile for everyone.

let editingId = null;

function field(name, label, value = '', type = 'text') {
  return `<label>${label}<input name="${name}" type="${type}" value="${esc(value ?? '')}"></label>`;
}

function thisMonth() { return today().slice(0, 7); }

// Monthly pay. Approved unpaid leave this month is deducted per day.
function payrollFor(p) {
  const s = Store.data.settings;
  const gross = Math.round(p.salary * (1 + s.allowanceRate / 100));
  const tax = Math.round(gross * s.taxRate / 100);
  const unpaidDays = Store.data.leaves
    .filter(l => l.personId === p.id && l.status === 'approved' && l.type === 'Unpaid' && l.from.startsWith(thisMonth()))
    .reduce((n, l) => n + l.days, 0);
  const leaveCut = Math.round((p.salary / 30) * unpaidDays);
  return { gross, tax, leaveCut, net: gross - tax - leaveCut };
}

function renderPeople(view) {
  const people = Store.data.profiles;
  const e = people.find(p => p.id === editingId) || {};

  view.innerHTML = `
    <section class="card">
      <h3 class="section-title">${e.id ? `Edit ${esc(e.name)}` : 'Add employee'}</h3>
      <form id="empForm" class="form-grid">
        ${field('name', 'Full name', e.name)}
        ${field('username', 'Username', e.username)}
        ${field('password', e.id ? 'New password (optional)' : 'Password', '', 'password')}
        <label>Role <select name="role">${['employee', 'manager', 'hr', 'admin'].map(r =>
          `<option ${e.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
        ${field('email', 'Email', e.email)}
        ${field('phone', 'Phone', e.phone)}
        ${field('department', 'Department', e.department)}
        ${field('title', 'Job title', e.title)}
        <label>Reports to <select name="managerId"><option value="">None</option>${people
          .filter(p => p.id !== e.id)
          .map(p => `<option value="${p.id}" ${p.id === e.managerId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
        ${field('salary', 'Monthly salary', e.salary, 'number')}
        ${field('joined', 'Joined', e.joined, 'date')}
        <div class="actions">
          <button class="btn" type="submit">${e.id ? 'Save changes' : 'Add employee'}</button>
          ${e.id ? '<button class="btn ghost" type="button" id="cancelEdit">Cancel</button>' : ''}
        </div>
      </form>
    </section>

    <section class="card">
      <h3 class="section-title">Directory</h3>
      <table>
        <thead><tr><th>Name</th><th>Role</th><th>Department</th><th>Reports to</th><th>Salary</th><th></th></tr></thead>
        <tbody>${people.map(p => `
          <tr>
            <td><b>${esc(p.name)}</b><div class="muted">${esc(p.title)}</div></td>
            <td><span class="role ${p.role}">${p.role}</span></td>
            <td>${esc(p.department)}</td>
            <td>${esc(profileName(p.managerId))}</td>
            <td>${p.salary}</td>
            <td><button class="btn small" data-edit="${p.id}">Edit</button></td>
          </tr>`).join('')}
        </tbody>
      </table>
    </section>

    <section class="card">
      <h3 class="section-title">Payroll for ${thisMonth()}</h3>
      <table>
        <thead><tr><th>Name</th><th>Gross</th><th>Tax</th><th>Unpaid leave</th><th>Net pay</th><th></th></tr></thead>
        <tbody>${people.map(p => {
          const r = payrollFor(p);
          return `<tr><td>${esc(p.name)}</td><td>${r.gross}</td><td>-${r.tax}</td><td>-${r.leaveCut}</td>
            <td><b>${r.net}</b></td><td><button class="btn small" data-slip="${p.id}">Payslip</button></td></tr>`;
        }).join('')}
        </tbody>
      </table>
    </section>`;

  document.getElementById('empForm').onsubmit = e => {
    e.preventDefault();
    savePerson(new FormData(e.target));
  };

  view.onclick = e => {
    const ed = e.target.closest('[data-edit]');
    const sl = e.target.closest('[data-slip]');
    if (ed) { editingId = ed.dataset.edit; renderPeople(view); }
    if (e.target.id === 'cancelEdit') { editingId = null; renderPeople(view); }
    if (sl) openPayslip(people.find(p => p.id === sl.dataset.slip));
  };
}

async function savePerson(fd) {
  const v = Object.fromEntries(fd.entries());
  const d = Store.data;
  const existing = d.profiles.find(p => p.id === editingId);
  const username = (v.username || '').trim().toLowerCase();

  if (!v.name || !username) return toast('Name and username are required.');
  if (d.profiles.some(p => p.username === username && p.id !== editingId)) return toast('That username is taken.');
  if (!existing && !v.password) return toast('Set a password for the new employee.');

  const rec = existing || { id: uid('p-'), salt: uid('s') };
  Object.assign(rec, {
    name: v.name.trim(), username, role: v.role, email: v.email, phone: v.phone,
    department: v.department, title: v.title, managerId: v.managerId || null,
    salary: Number(v.salary) || 0, joined: v.joined
  });
  if (v.password) rec.passwordHash = await hashPassword(v.password, rec.salt);
  if (!existing) d.profiles.push(rec);

  editingId = null;
  Store.save();
  logActivity(`${existing ? 'Updated' : 'Added'} employee ${rec.name}`);
  toast(`${rec.name} saved.`);
  renderPeople(document.getElementById('view'));
}

// Opens a printable payslip in a new window.
function openPayslip(p) {
  const r = payrollFor(p);
  const s = Store.data.settings;
  const w = window.open('', '_blank');
  if (!w) return toast('Allow pop-ups to view the payslip.');
  w.document.write(`<!DOCTYPE html><html><head><title>Payslip - ${esc(p.name)}</title>
    <style>body{font-family:system-ui;padding:32px;border:3px solid #111;max-width:560px}
    h1{color:#FF7A00;margin:0}td{padding:8px 14px;border-bottom:1px solid #111}</style></head><body>
    <h1>${esc(s.company)}</h1><h3>Payslip for ${thisMonth()}</h3>
    <p><b>${esc(p.name)}</b> &middot; ${esc(p.title)} &middot; ${esc(p.department)}</p>
    <table>
      <tr><td>Basic salary</td><td>${p.salary}</td></tr>
      <tr><td>Allowances (${s.allowanceRate}%)</td><td>${r.gross - p.salary}</td></tr>
      <tr><td>Tax (${s.taxRate}%)</td><td>-${r.tax}</td></tr>
      <tr><td>Unpaid leave</td><td>-${r.leaveCut}</td></tr>
      <tr><td><b>Net pay</b></td><td><b>${r.net}</b></td></tr>
    </table></body></html>`);
  w.document.close();
  w.print();
}

function renderProfile(view) {
  const p = curProfile();
  const r = payrollFor(p);

  view.innerHTML = `
    <section class="card">
      <h3 class="section-title">${esc(p.name)}</h3>
      <p class="muted">${esc(p.title)} &middot; ${esc(p.department)} &middot; ${esc(p.role)}</p>
      <p>Email: ${esc(p.email)}<br>Reports to: ${esc(profileName(p.managerId))}<br>Joined: ${esc(p.joined)}</p>
      <form id="myForm" class="form-grid">
        ${field('phone', 'Phone', p.phone)}
        <div class="actions"><button class="btn" type="submit">Update phone</button></div>
      </form>
    </section>
    <section class="card">
      <h3 class="section-title">This month</h3>
      <p>Estimated net pay: <b>${r.net}</b></p>
      <button class="btn" id="mySlip">View payslip</button>
    </section>`;

  document.getElementById('myForm').onsubmit = e => {
    e.preventDefault();
    p.phone = new FormData(e.target).get('phone').trim();
    Store.save();
    toast('Phone updated.');
    renderProfile(view);
  };
  document.getElementById('mySlip').onclick = () => openPayslip(p);
}
