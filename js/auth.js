// auth.js - login, session, and role permissions.

// Which pages each role may open.
const PERMS = {
  admin:    ['dashboard', 'flow', 'tasks', 'sites', 'people', 'leave', 'reviews', 'profile'],
  hr:       ['dashboard', 'tasks', 'sites', 'leave', 'reviews', 'profile'],
  manager:  ['dashboard', 'flow', 'tasks', 'sites', 'leave', 'reviews', 'profile'],
  employee: ['dashboard', 'tasks', 'sites', 'leave', 'reviews', 'profile']
};

function can(page) {
  const me = curProfile();
  return !!me && PERMS[me.role].includes(page);
}

// Salted SHA-256. Fine for a browser demo. A real system hashes on a server.
async function hashPassword(password, salt) {
  if (!crypto?.subtle) throw new Error('Open this app through http://localhost to enable login.');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + password));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function setupLogin() {
  document.getElementById('loginForm').onsubmit = async e => {
    e.preventDefault();
    const err = document.getElementById('loginError');
    const name = document.getElementById('loginUser').value.trim().toLowerCase();
    const pass = document.getElementById('loginPass').value;
    const user = Store.data.profiles.find(p => p.username === name);
    try {
      const ok = user && (await hashPassword(pass, user.salt)) === user.passwordHash;
      if (!ok) { err.textContent = 'Wrong username or password.'; return; }
      err.textContent = '';
      Store.data.currentProfileId = user.id;
      logActivity(`${user.name} logged in`);
      e.target.reset();
      showApp();
    } catch (ex) {
      err.textContent = ex.message;
    }
  };
}

function logout() {
  Store.data.currentProfileId = null;
  Store.save();
  showApp();
}
