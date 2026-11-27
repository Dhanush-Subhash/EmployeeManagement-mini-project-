// store.js - data, saving, roles, and workflow rules. Saved in the browser (localStorage).
const STORE_KEY = 'flowpilot-v2';
const STATUS_LABELS = { todo: 'To do', doing: 'In progress', done: 'Done' };

const Store = {
  data: null,
  async load() {
    try { this.data = JSON.parse(localStorage.getItem(STORE_KEY)); } catch (e) { this.data = null; }
    if (!this.data) this.data = await seedData();
    let migrated = false;
    if (!Array.isArray(this.data.notifications)) this.data.notifications = [];
    if (!Array.isArray(this.data.reassignmentLog)) this.data.reassignmentLog = [];
    if (!Array.isArray(this.data.sites)) {
      migrated = true;
      const legacyFlow = this.data.flow;
      this.data.sites = legacyFlow ? [{
        id: 'site-imported', client: 'Existing client', name: 'Existing solar project', location: '',
        createdAt: new Date().toISOString(), flow: legacyFlow
      }] : [];
      if (legacyFlow && this.data.profiles?.length) {
        this.data.sites.push(
          makeSampleSite('site-shanti', 'Shanti Housing Society', 'Shanti Heights Rooftop', 'Pune', ['p-meena', 'p-mgr', 'p-ravi'], 18),
          makeSampleSite('site-cedar', 'Cedar Logistics', 'Cedar Grove Warehouse', 'Nashik', ['p-ravi', 'p-meena', 'p-ravi'], 30)
        );
      }
      delete this.data.flow;
      this.data.sites.forEach(site => {
        const firstWork = site.flow.nodes.find(n => n.assignee && n.status !== 'done' && isReady(n));
        if (firstWork) this.data.notifications.push({
          id: uid('nt'), recipientId: firstWork.assignee,
          text: `Work is ready: "${firstWork.label}" at ${site.name}.`,
          at: new Date().toISOString(), read: false
        });
      });
    }
    if (!this.data.activeSiteId || !this.data.sites.some(s => s.id === this.data.activeSiteId)) {
      this.data.activeSiteId = this.data.sites[0]?.id || null;
      migrated = true;
    }
    if (migrated) this.save();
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

  const sites = [{
    id: 'site-north-ridge', client: 'SunPeak Homes', name: 'North Ridge Residence', location: 'Pune',
    createdAt: new Date().toISOString(), flow: { nodes, edges }
  },
  makeSampleSite('site-shanti', 'Shanti Housing Society', 'Shanti Heights Rooftop', 'Pune', ['p-meena', 'p-mgr', 'p-ravi'], 18),
  makeSampleSite('site-cedar', 'Cedar Logistics', 'Cedar Grove Warehouse', 'Nashik', ['p-ravi', 'p-meena', 'p-ravi'], 30)];
  const notifications = sites.flatMap(site => {
    const firstWork = site.flow.nodes.find(n => n.assignee && n.status !== 'done');
    return firstWork ? [{
      id: uid('nt'), recipientId: firstWork.assignee,
      text: `Work is ready: "${firstWork.label}" at ${site.name}.`,
      at: new Date().toISOString(), read: false
    }] : [];
  });

  return {
    profiles,
    currentProfileId: null,
    sites, activeSiteId: sites[0].id,
    attendance: [], leaves: [], reviews: [], activity: [], notifications,
    reassignmentLog: [],
    settings: { company: 'FlowPilot Demo Co.', taxRate: 10, allowanceRate: 10, annualLeave: 18 }
  };
}

function makeSampleSite(id, client, name, location, owners, offsetHours = 12) {
  const due = hours => {
    const d = new Date(Date.now() + hours * 3600e3);
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  const mk = (key, type, label, x, owner, status, hours) => ({
    id: `${id}-${key}`, type, label, x, y: 190, assignee: owner, status,
    deadline: hours == null ? '' : due(offsetHours + hours), startedAt: null, doneAt: null
  });
  const nodes = [
    mk('start', 'terminal', 'Start', 40, null, 'done', null),
    mk('survey', 'process', 'Site survey', 200, owners[0], 'todo', 0),
    mk('design', 'process', 'Design and approval', 390, owners[1], 'todo', 18),
    mk('install', 'process', 'Panel installation', 580, owners[2], 'todo', 42),
    mk('inspect', 'process', 'Electrical inspection', 770, owners[0], 'todo', 64),
    mk('commission', 'process', 'Commission system', 960, owners[2], 'todo', 84),
    mk('end', 'terminal', 'End', 1160, null, 'todo', null)
  ];
  nodes[0].doneAt = new Date().toISOString();
  const edges = nodes.slice(1).map((node, index) => ({ id: `${id}-edge-${index + 1}`, from: nodes[index].id, to: node.id }));
  return { id, client, name, location, createdAt: new Date().toISOString(), flow: { nodes, edges } };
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

function sites() { return Store.data.sites || []; }

function currentSite() {
  return sites().find(s => s.id === Store.data.activeSiteId) || sites()[0] || null;
}

function currentFlow() { return currentSite()?.flow || { nodes: [], edges: [] }; }

function siteForNode(nodeOrId) {
  const id = typeof nodeOrId === 'string' ? nodeOrId : nodeOrId?.id;
  return sites().find(site => site.flow.nodes.some(n => n.id === id)) || null;
}

function nodeById(id) {
  for (const site of sites()) {
    const node = site.flow.nodes.find(n => n.id === id);
    if (node) return node;
  }
  return null;
}

function taskSiteName(node) {
  const site = siteForNode(node);
  return site ? `${site.name} (${site.client})` : 'Unassigned site';
}

function predecessors(id) {
  const site = siteForNode(id);
  return (site?.flow.edges || []).filter(e => e.to === id).map(e => nodeById(e.from)).filter(Boolean);
}

// A step is ready when it is not finished and every step before it is done.
function isReady(node) {
  return node.status !== 'done' && predecessors(node.id).every(p => p.status === 'done');
}

// Only steps with an assignee are work items. Start and End are structure.
function tasks() { return sites().flatMap(site => site.flow.nodes.filter(n => n.assignee)); }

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
    notifyWorkLeaders(assignee, `${assignee.name} started "${node.label}" at ${taskSiteName(node)}.`);
  }
  if (assignee && status === 'done') {
    notifyWorkLeaders(assignee, `${assignee.name} completed "${node.label}" at ${taskSiteName(node)}.`);
    (siteForNode(node)?.flow.edges || [])
      .filter(edge => edge.from === node.id)
      .map(edge => nodeById(edge.to))
      .filter(next => next && next.assignee && next.status !== 'done' && isReady(next))
      .forEach(next => notifyUser(next.assignee, `You can now start "${next.label}" at ${taskSiteName(next)}.`));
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
