async function loadTrainingTab() {
  const el = document.getElementById('tabContent');
  el.innerHTML = '<p class="muted">Training summary load ho rahi hai...</p>';
  const res = await apiCall({ action: 'getTrainingSummary', mobile: STATE.user.mobile });
  if (!res.ok) { el.innerHTML = `<p class="msg-err">${res.error}</p>`; return; }
  const s = res.summary;
  const rows = res.items || [];

  el.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card"><div class="label">Total Live Trainings</div><div class="val">${s.totalLive}</div></div>
      <div class="kpi-card"><div class="label">Completed</div><div class="val" style="color:#166534;">${s.completedCount}</div></div>
      <div class="kpi-card"><div class="label">Pending</div><div class="val" style="color:#b45309;">${s.pendingCount}</div></div>
      <div class="kpi-card"><div class="label">Avg Score</div><div class="val">${s.avgScore}</div></div>
      <div class="kpi-card"><div class="label">Certificates</div><div class="val">${s.certificates}</div></div>
    </div>

    <div class="excel-wrap">
      <table class="excel-table">
        <thead><tr><th>Training Module</th><th>Score</th><th>Status</th><th>Certificate ID</th></tr></thead>
        <tbody>${rows.map(i => `<tr><td>${i.title}</td><td>${i.score}%</td><td>${i.status}</td><td>${i.certId || '-'}</td></tr>`).join('') || '<tr><td colspan="4">Abhi koi training record nahi hai.</td></tr>'}</tbody>
      </table>
    </div>

    <div class="mobile-cards">
      ${rows.map(i => `
        <div class="m-card">
          <div class="m-card-top">
            <span class="st-GREEN">${i.status}</span>
            <b>Score: ${i.score}%</b>
          </div>
          <div class="m-card-title">${i.title}</div>
          <div class="m-card-sub">Cert ID: ${i.certId || '-'}</div>
        </div>
      `).join('') || '<p class="muted">Abhi koi training record nahi hai.</p>'}
    </div>
  `;
}

async function loadRosterTab() {
  const el = document.getElementById('tabContent');
  el.innerHTML = '<p class="muted">Field Roster load ho raha hai...</p>';
  const res = await apiCall({ action: 'getRoster', mobile: STATE.user.mobile, role: STATE.user.role });
  const isAdmin = STATE.user.role === 'ADMIN';
  const items = res.items || [];

  el.innerHTML = `
    <div class="filter-bar">
      <input id="rDate" type="date" />
      <input id="rLoc" placeholder="Hospital / City" />
      <input id="rPurp" placeholder="Visit Purpose" style="flex:1;" />
      <input id="rTime" placeholder="Time (e.g. 10:00 AM - 2:00 PM)" />
      ${isAdmin ? `<input id="rTag" placeholder="Tag Mobiles (comma sep.)" style="min-width:170px;" />` : ''}
      <button type="button" class="btn-primary" style="width:auto; margin-top:0; padding:8px 14px;" onclick="submitRoster()">+ Add Schedule</button>
    </div>

    <!-- Desktop Table -->
    <div class="excel-wrap">
      <table class="excel-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Agent / Tagged</th>
            <th>Hospital / City</th>
            <th>Purpose</th>
            <th>Time</th>
            <th>Status</th>
            ${isAdmin ? '<th>Admin Action</th>' : ''}
          </tr>
        </thead>
        <tbody>
          ${items.map(r => {
            const stCls = r.status === 'APPROVED' ? 'st-GREEN' : (r.status === 'REJECTED' ? 'st-RED' : 'st-YELLOW');
            return `
              <tr>
                <td>${r.date}</td>
                <td>
                  <b>${r.agentName}</b>
                  ${r.taggedMobiles && r.taggedMobiles.length ? `<br><small class="muted">Tagged: ${r.taggedMobiles.join(', ')}</small>` : ''}
                </td>
                <td>${r.location}</td>
                <td>${r.purpose}</td>
                <td>${r.timeSlot}</td>
                <td><span class="${stCls}">${r.status}</span>${r.remark ? `<br><small>${r.remark}</small>` : ''}</td>
                ${isAdmin ? `<td>
                  <button type="button" class="btn-sm" onclick="adminActRoster('${r.id}','APPROVED', '${(r.taggedMobiles || []).join(',')}')">Approve / Tag</button>
                  <button type="button" class="btn-sm" onclick="adminActRoster('${r.id}','REJECTED', '${(r.taggedMobiles || []).join(',')}')">Reject</button>
                </td>` : ''}
              </tr>
            `;
          }).join('') || '<tr><td colspan="7">Koi schedule nahi mila.</td></tr>'}
        </tbody>
      </table>
    </div>

    <!-- Mobile Card View -->
    <div class="mobile-cards">
      ${items.map(r => {
        const stCls = r.status === 'APPROVED' ? 'st-GREEN' : (r.status === 'REJECTED' ? 'st-RED' : 'st-YELLOW');
        return `
          <div class="m-card">
            <div class="m-card-top">
              <b>${r.date} · ${r.timeSlot || '-'}</b>
              <span class="${stCls}">${r.status}</span>
            </div>
            <div class="m-card-title">${r.location}</div>
            <div class="m-card-sub">
              <b>${r.agentName}</b>${r.purpose ? ` — ${r.purpose}` : ''}
              ${r.taggedMobiles && r.taggedMobiles.length ? `<br><small class="muted">Tagged: ${r.taggedMobiles.join(', ')}</small>` : ''}
              ${r.remark ? `<br><small>Remark: ${r.remark}</small>` : ''}
            </div>
            ${isAdmin ? `
              <div class="m-card-actions">
                <button type="button" class="btn-sm" onclick="adminActRoster('${r.id}','APPROVED', '${(r.taggedMobiles || []).join(',')}')">Approve / Tag</button>
                <button type="button" class="btn-sm" onclick="adminActRoster('${r.id}','REJECTED', '${(r.taggedMobiles || []).join(',')}')">Reject</button>
              </div>
            ` : ''}
          </div>
        `;
      }).join('') || '<p class="muted">Koi schedule nahi mila.</p>'}
    </div>
  `;
}

async function submitRoster() {
  const date = document.getElementById('rDate').value;
  const location = document.getElementById('rLoc').value.trim();
  const purpose = document.getElementById('rPurp').value.trim();
  const timeSlot = document.getElementById('rTime').value.trim();
  const taggedMobiles = document.getElementById('rTag') ? document.getElementById('rTag').value.trim() : '';
  if (!date || !location) return showToast('Date aur Location zaroori hai');

  const res = await apiCall({
    action: 'saveRosterEntry',
    mobile: STATE.user.mobile,
    role: STATE.user.role,
    userName: STATE.user.name,
    date,
    location,
    purpose,
    timeSlot,
    taggedMobiles
  });
  if (res.ok) { showToast('Schedule submitted'); loadRosterTab(); }
}

async function adminActRoster(id, status, existingTags) {
  const taggedMobiles = prompt('Tag Mobiles (10-digit, comma se alag karein):', existingTags || '');
  if (taggedMobiles === null) return;
  const remark = prompt('Admin Remark (optional):') || '';
  const res = await apiCall({
    action: 'adminUpdateRoster',
    role: STATE.user.role,
    id,
    status,
    taggedMobiles,
    remark
  });
  if (res.ok) { showToast('Roster ' + status); loadRosterTab(); }
}
