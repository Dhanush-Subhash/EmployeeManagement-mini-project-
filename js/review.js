// review.js - performance reviews. Leaders write them. Employees read their own.

const CRITERIA = ['Quality', 'Punctuality', 'Teamwork'];

function renderReviews(view) {
  const me = curProfile();
  const d = Store.data;
  const canWrite = ['admin', 'hr', 'manager'].includes(me.role);
  const targets = me.role === 'manager'
    ? d.profiles.filter(p => p.managerId === me.id)
    : d.profiles.filter(p => p.id !== me.id);
  const visible = d.reviews.filter(r =>
    ['admin', 'hr'].includes(me.role) || r.personId === me.id || r.reviewerId === me.id);

  view.innerHTML = `
    ${canWrite && targets.length ? `
      <section class="card">
        <h3 class="section-title">New review</h3>
        <form id="reviewForm" class="form-grid">
          <label>Employee <select name="personId">${targets.map(p =>
            `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label>
          <label>Period <input name="period" placeholder="e.g. Oct 2026" required></label>
          ${CRITERIA.map(c => `
            <label>${c} (1-5) <select name="${c}">${[1, 2, 3, 4, 5].map(n =>
              `<option ${n === 3 ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`).join('')}
          <label>Goals for next period <input name="goals"></label>
          <label>Comments <input name="comments"></label>
          <div class="actions"><button class="btn" type="submit">Save review</button></div>
        </form>
      </section>` : ''}

    <section class="card">
      <h3 class="section-title">Reviews</h3>
      ${visible.length ? visible.slice().reverse().map(r => {
        const avg = (CRITERIA.reduce((n, c) => n + r.scores[c], 0) / CRITERIA.length).toFixed(1);
        return `
          <div class="task">
            <div>
              <b>${esc(profileName(r.personId))}</b> &middot; ${esc(r.period)}
              <div class="muted">${CRITERIA.map(c => `${c}: ${r.scores[c]}`).join(' &middot; ')}</div>
              <div class="muted">Goals: ${esc(r.goals || '-')}${r.comments ? ' &middot; ' + esc(r.comments) : ''}</div>
            </div>
            <span class="badge">Avg ${avg}/5</span>
          </div>`;
      }).join('') : '<div class="empty">No reviews yet.</div>'}
    </section>`;

  const form = document.getElementById('reviewForm');
  if (form) {
    form.onsubmit = e => {
      e.preventDefault();
      const f = new FormData(e.target);
      const scores = Object.fromEntries(CRITERIA.map(c => [c, Number(f.get(c))]));
      d.reviews.push({
        id: uid('r'), personId: f.get('personId'), reviewerId: me.id, period: f.get('period'),
        scores, goals: f.get('goals'), comments: f.get('comments'), createdAt: new Date().toISOString()
      });
      Store.save();
      logActivity(`${me.name} reviewed ${profileName(f.get('personId'))} (${f.get('period')})`);
      toast('Review saved.');
      renderReviews(view);
    };
  }
}
