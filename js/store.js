// store.js - data, saving, roles, and workflow rules. Saved in the browser (localStorage).
const STORE_KEY = 'flowpilot-v2';
const STATUS_LABELS = { todo: 'To do', doing: 'In progress', done: 'Done' };

const Store = {
  data: null,
  async load() {
    try { this.data = JSON.parse(localStorage.getItem(STORE_KEY)); } catch (e) { this.data = null; }
    if (!this.data) this.data = await seedData();
    if (!Array.isArray(this.data.notifications)) this.data.notifications = [];
    return this.data;
  },
  save() { localStorage.setItem(STORE_KEY, JSON.stringify(this.data)); }
};

async function seedData() {
  const pad = n => String(n).padStart(2, '0');
  const localIn = h => {
    const d = new Date(Date.now() + h * 3600e3);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  const mk = (id, type, label, x, y, assignee, status, deadline) =>
    ({ id, type, label, x, y, assignee, status, deadline, startedAt: null, doneAt: null });

  const nodes = [
    mk('n1', 'terminal', 'Start', 40, 200, null, 'done', ''),
    mk('n2', 'process', 'Collect documents', 200, 190, 'p-ravi', 'doing', localIn(24)),
    mk('n3', 'decision', 'Documents complete?', 380, 185, 'p-hr', 'todo', localIn(26)),
    mk('n4', 'process', 'Site survey', 560, 190, 'p-meena', 'todo', localIn(48)),
    mk('n5', 'process', 'Install panels', 740, 190, 'p-ravi', 'todo', localIn(96)),
    mk('n6', 'terminal', 'End', 920, 200, null, 'todo', '')
  ];
  nodes[0].doneAt = new Date().toISOString();
  nodes[1].startedAt = new Date().toISOString();
  const edges = [['n1', 'n2'], ['n2', 'n3'], ['n3', 'n4'], ['n4', 'n5'], ['n5', 'n6']]
    .map(([from, to], i) => ({ id: 'e' + (i + 1), from, to }));

  // [id, name, role, username, password, department, title, reportsTo, monthly salary]
  const people = [
    ['p-admin', 'Admin', 'admin', 'admin', 'admin123', 'Head Office', 'Director', null, 90000],
    ['p-hr', 'Priya', 'hr', 'hr', 'hr12345', 'HR', 'HR Manager', 'p-admin', 60000],
    ['p-mgr', 'Arjun', 'manager', 'manager', 'mgr12345', 'Operations', 'Site Manager', 'p-admin', 70000],
    ['p-ravi', 'Ravi', 'employee', 'ravi', 'ravi123', 'Operations', 'Installer', 'p-mgr', 30000],
    ['p-meena', 'Meena', 'employee', 'meena', 'meena123', 'Operations', 'Surveyor', 'p-mgr', 32000]
  ];
  const profiles = await Promise.all(people.map(async ([id, name, role, username, pw, department, title, managerId, salary]) => {
    const salt = uid('s');
    return {
      id, name, role, username, salt, passwordHash: await hashPassword(pw, salt),
      email: `${username}@example.com`, phone: '', department, title, managerId, salary, joined: '2025-01-15'
    };
  }));

  return {
    profiles,
    currentProfileId: null,
    flow: { nodes, edges },
    attendance: [], leaves: [], reviews: [], activity: [], notifications: [],
    settings: { company: 'FlowPilot Demo Co.', taxRate: 10, allowanceRate: 10, annualLeave: 18 }
  };
}

// ---------- helpers ----------

function uid(prefix) { return prefix + Math.random().toString(36).slice(2, 8); }

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function nowTime() { return new Date().toTimeString().slice(0, 5); }

function curProfile() { return Store.data.profiles.find(p => p.id === Store.data.currentProfileId) || null; }

// Leaders (admin, HR, manager) see team-wide data. Employees see only their own.
function isAdmin() { return ['admin', 'hr', 'manager'].includes(curProfile()?.role); }

function profileName(id) {
  const p = Store.data.profiles.find(x => x.id === id);
  return p ? p.name : 'Unassigned';
}

function logActivity(text) {
  const list = Store.data.activity;
  list.unshift({ text, at: new Date().toISOString() });
  list.length = Math.min(list.length, 50);
  Store.save();
}

function nodeById(id) { return Store.data.flow.nodes.find(n => n.id === id); }

function predecessors(id) {
  return Store.data.flow.edges.filter(e => e.to === id).map(e => nodeById(e.from)).filter(Boolean);
}

// A step is ready when it is not finished and every step before it is done.
function isReady(node) {
  return node.status !== 'done' && predecessors(node.id).every(p => p.status === 'done');
}

// Only steps with an assignee are work items. Start and End are structure.
function tasks() { return Store.data.flow.nodes.filter(n => n.assignee); }

function fmtDate(iso) {
  if (!iso) return 'No deadline';
  return new Date(iso).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

// Returns { text, late }, or null when there is no deadline.
function timeLeft(deadline) {
  if (!deadline) return null;
  const diff = new Date(deadline) - Date.now();
  const abs = Math.abs(diff);
  const hours = Math.floor(abs / 3600e3);
  const days = Math.floor(hours / 24);
  const span = days > 0 ? `${days}d ${hours % 24}h` : `${hours}h ${Math.floor((abs % 3600e3) / 60e3)}m`;
  return diff >= 0 ? { text: `${span} left`, late: false } : { text: `${span} overdue`, late: true };
}

// ---------- step status ----------

function setStatus(node, status) {
  const previousStatus = node.status;
  if (previousStatus === status) return;
  node.status = status;
  const now = new Date().toISOString();
  if (status === 'doing' && !node.startedAt) node.startedAt = now;
  if (status === 'done') node.doneAt = node.doneAt || now;
  if (status !== 'done') node.doneAt = null;
  Store.save();

  const assignee = Store.data.profiles.find(p => p.id === node.assignee);
  if (assignee && status === 'doing') {
    notifyWorkLeaders(assignee, `${assignee.name} started "${node.label}".`);
  }
  if (assignee && status === 'done') {
    notifyWorkLeaders(assignee, `${assignee.name} completed "${node.label}".`);
    Store.data.flow.edges
      .filter(edge => edge.from === node.id)
      .map(edge => nodeById(edge.to))
      .filter(next => next && next.assignee && next.status !== 'done' && isReady(next))
      .forEach(next => notifyUser(next.assignee, `You can now start "${next.label}".`));
  }
  Store.save();
}

function startTask(node) {
  if (!isReady(node)) return toast('This step is not ready yet. Finish the steps before it first.');
  setStatus(node, 'doing');
  toast(`Started: ${node.label}`);
}

function finishTask(node) {
  if (node.status === 'done') return;
  if (predecessors(node.id).some(p => p.status !== 'done')) {
    return toast('Finish the earlier steps before marking this one done.');
  }
  setStatus(node, 'done');
  logActivity(`${profileName(node.assignee)} finished "${node.label}"`);
  toast(`Done: ${node.label}. Next steps are unlocked.`);
}
