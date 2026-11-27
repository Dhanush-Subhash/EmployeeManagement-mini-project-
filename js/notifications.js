// notifications.js - user inbox and work update notifications.

function notifyUser(userId, text) {
  if (!userId || !Store.data.profiles.some(p => p.id === userId)) return;
  Store.data.notifications.unshift({
    id: uid('nt'),
    recipientId: userId,
    text,
    at: new Date().toISOString(),
    read: false
  });
  Store.data.notifications.length = Math.min(Store.data.notifications.length, 200);
  Store.save();
  if (typeof refreshNotifications === 'function' && curProfile()?.id === userId) refreshNotifications();
}

function notifyWorkLeaders(employee, text) {
  const recipients = new Set([employee.managerId]);
  Store.data.profiles
    .filter(p => p.role === 'admin' || p.role === 'hr')
    .forEach(p => recipients.add(p.id));
  recipients.delete(curProfile()?.id);
  recipients.forEach(id => notifyUser(id, text));
}

function userNotifications() {
  const me = curProfile();
  if (!me) return [];
  return Store.data.notifications.filter(n => n.recipientId === me.id);
}

function refreshNotifications() {
  const toggle = document.getElementById('notificationToggle');
  const panel = document.getElementById('notificationPanel');
  const count = document.getElementById('notificationCount');
  const list = document.getElementById('notificationList');
  if (!toggle || !panel || !count || !list) return;

  const notifications = userNotifications();
  const unread = notifications.filter(n => !n.read).length;
  count.textContent = unread > 99 ? '99+' : String(unread);
  count.hidden = unread === 0;
  toggle.setAttribute('aria-expanded', String(!panel.hidden));
  list.innerHTML = notifications.length ? notifications.map(n => `
    <button class="notification-item ${n.read ? '' : 'unread'}" type="button" data-notification="${esc(n.id)}">
      <span>${esc(n.text)}</span>
      <time>${esc(new Date(n.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }))}</time>
    </button>`).join('') : '<div class="empty notification-empty">No notifications yet.</div>';
}

function setupNotifications() {
  const toggle = document.getElementById('notificationToggle');
  const panel = document.getElementById('notificationPanel');
  if (!toggle || !panel) return;

  toggle.onclick = () => {
    panel.hidden = !panel.hidden;
    refreshNotifications();
  };
  document.getElementById('notificationList').onclick = e => {
    const item = e.target.closest('[data-notification]');
    if (!item) return;
    const notification = userNotifications().find(n => n.id === item.dataset.notification);
    if (notification) {
      notification.read = true;
      Store.save();
      refreshNotifications();
    }
  };
  document.getElementById('markNotificationsRead').onclick = () => {
    userNotifications().forEach(n => { n.read = true; });
    Store.save();
    refreshNotifications();
  };
  document.addEventListener('click', e => {
    if (!e.target.closest('.notification-wrap')) {
      panel.hidden = true;
      refreshNotifications();
    }
  });
  refreshNotifications();
}
