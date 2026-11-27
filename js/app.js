// app.js - boot, login gate, permission-based sidebar and router, toast messages.

const PAGES = [
  { key: 'dashboard', label: 'Dashboard', title: 'Dashboard', render: renderDashboard },
  { key: 'flow', label: 'Site Flowcharts', title: 'Site flowcharts', render: renderFlowPage },
  { key: 'tasks', label: 'Tasks', title: 'Tasks', render: renderTasks },
  { key: 'sites', label: 'Sites & Schedule', title: 'Sites and work schedule', render: renderSites },
  { key: 'people', label: 'Employees', title: 'Employees and payroll', render: renderPeople },
  { key: 'leave', label: 'Leave & Attendance', title: 'Leave and attendance', render: renderLeave },
  { key: 'reviews', label: 'Performance', title: 'Performance reviews', render: renderReviews },
  { key: 'profile', label: 'My Profile', title: 'My profile', render: renderProfile }
];

// Shows the login screen or the app, depending on who is signed in.
function showApp() {
  const me = curProfile();
  document.getElementById('login').hidden = !!me;
  document.getElementById('shell').hidden = !me;
  if (!me) return;

  document.getElementById('userChip').textContent = `${me.name} · ${me.role}`;
  document.getElementById('nav').innerHTML = PAGES
    .filter(p => can(p.key))
    .map(p => `<a class="nav-link" href="#/${p.key}" data-key="${p.key}">${p.label}</a>`)
    .join('');
  refreshNotifications();
  navigate();
}

function navigate() {
  if (!curProfile()) return;
  const key = location.hash.replace('#/', '');
  const requestedPage = PAGES.find(p => p.key === key);
  if (requestedPage && !can(requestedPage.key)) toast('you dont have access');
  const page = PAGES.find(p => p.key === key && can(p.key)) || PAGES.find(p => can(p.key));

  document.querySelectorAll('.nav-link').forEach(a => a.classList.toggle('active', a.dataset.key === page.key));
  document.getElementById('pageTitle').textContent = page.title;

  const view = document.getElementById('view');
  view.onclick = null;
  view.onchange = null;
  page.render(view);
}

function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 2200);
}

async function init() {
  try {
    await Store.load();
  } catch (ex) {
    document.getElementById('loginError').textContent = ex.message;
  }
  setupLogin();
  document.getElementById('logoutBtn').onclick = logout;
  setupNotifications();
  setupMobileNav();
  window.addEventListener('hashchange', navigate);
  document.addEventListener('keydown', onFlowKey);
  showApp();
}

function setupMobileNav() {
  const toggle = document.getElementById('mobileMenuToggle');
  const backdrop = document.getElementById('navBackdrop');
  const shell = document.getElementById('shell');
  if (!toggle || !backdrop || !shell) return;

  const close = () => {
    shell.classList.remove('menu-open');
    backdrop.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Open navigation');
    document.body.classList.remove('nav-open');
  };
  toggle.onclick = () => {
    const open = !shell.classList.contains('menu-open');
    shell.classList.toggle('menu-open', open);
    backdrop.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    document.body.classList.toggle('nav-open', open);
  };
  backdrop.onclick = close;
  document.getElementById('nav').addEventListener('click', e => {
    if (e.target.closest('.nav-link')) close();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') close();
  });
  window.matchMedia('(min-width: 901px)').addEventListener('change', close);
}

init();
