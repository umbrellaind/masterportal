let COMPLAINTS_DATA = [];

async function loadComplaintsTab() {
  const el = document.getElementById('tabContent');
  el.innerHTML = '<p class="muted">Query Desk load ho raha hai...</p>';
  const res = await apiCall({ action: 'getComplaints', mobile: STATE.user.mobile, role: STATE.user.role });
  if (!res.ok) { el.innerHTML = `<p class="msg-err">${res.error}</p>`; return; }
  COMPLAINTS_DATA = res.items || [];
  const s = res.stats;

  el.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card"><div class="label">Open / Running</div><div class="val">${s.open}</div></div>
      <div class="kpi-card"><div class="label">High Priority (Red)</div><div class="val" style="color:#b91c1c;">${s.red}</div></div>
      <div class="kpi-card"><div class="label">Solved / Closed (Green)</div><div class="val" style="color:#166534;">${s.closed}</div></div>
      <div class="kpi-card"><div class="label">Average TAT</div><div class="val">${s.avgTat}</div></div>
    </div>

    <div class="filter-bar">
      <input id="qTopic" placeholder="Hospital / Topic" />
      <input id="qIssue" placeholder="Problem / Call Detail" style="flex:1; min-width:200px;" />
      <select id="qPrio"><option value="YELLOW">Yellow (Running)</option><option value="RED">Red (Urgent/Stuck)</option></select>
      <button class="btn-primary" style="width:auto; padding:8px 14px;" onclick="submitNewComplaint()">+ Log Query</button>
    </div>

    <div class="filter-bar">
      <input id="qSearch" placeholder="Search #Code or Hospital..." oninput="renderComplaintTable()" />
      <select id="qStatusFilter" onchange="renderComplaintTable()">
        <option value="">All Status</option><option value="RED">🔴 Red Only</option><option value="YELLOW">🟡 Yellow Only</option><option value="GREEN">🟢 Green Only</option>
      </select>
    </div>

    <div class="excel-wrap"><table class="excel-table" id="qTable"></table></div>
  `;
  renderComplaintTable();
}

function renderComplaintTable() {
  const q = (document.getElementById('qSearch')?.value || '').toLowerCase();
  const st = document.getElementById('qStatusFilter')?.value || '';
  const isAdmin = STATE.user.role === 'ADMIN';

  const list = COMPLAINTS_DATA.filter(c => {
    if (st && c.status !== st) return false;
    if (q && !(c.code.toLowerCase().includes(q) || c.topic.toLowerCase().includes(q) || c.issue.toLowerCase().includes(q))) return false;
    return true;
  });

  const maxUpd = Math.max(3, ...list.map(c => c.updates.length));
  let head = `<thead><tr>
    <th class="sticky-1">Status</th>
    <th class="sticky-2">Code</th>
    <th class="sticky-3">Topic / Issue & Actions</th>`;
  for (let i = 1; i <= maxUpd; i++) head += `<th>Update ${i} →</th>`;
  head += `</tr></thead>`;

  const body = list.map(c => {
    let row = `<tr>
      <td class="sticky-1"><span class="st-${c.status}">${c.status}</span><br><small class="muted">${c.closeReason || c.createdByName}</small></td>
      <td class="sticky-2">${c.code}</td>
      <td class="sticky-3">
        <b>${c.topic}</b>: ${c.issue}<br>
        <div style="margin-top:4px; display:flex; gap:4px; flex-wrap:wrap;">
          ${c.status !== 'GREEN' ? `<button class="btn-sm" onclick="promptAddUpdate('${c.code}')">+ Update</button>` : ''}
          ${isAdmin ? `<button class="btn-sm" onclick="promptTagUser('${c.code}', '${c.taggedMobiles.join(',')}')">Tag</button>` : ''}
          ${isAdmin && c.status !== 'GREEN' ? `<button class="btn-sm" style="background:#dcfce7;" onclick="promptCloseQuery('${c.code}')">Close (Green)</button>` : ''}
        </div>
      </td>`;
    for (let i = 0; i < maxUpd; i++) {
      row += `<td class="upd-cell">${c.updates[i] || ''}</td>`;
    }
    return row + `</tr>`;
  }).join('');

  document.getElementById('qTable').innerHTML = head + `<tbody>${body}</tbody>`;
}

async function submitNewComplaint() {
  const topic = document.getElementById('qTopic').value.trim();
  const issue = document.getElementById('qIssue').value.trim();
  const priority = document.getElementById('qPrio').value;
  if (!topic || !issue) return showToast('Topic aur Issue dono likhein');
  const res = await apiCall({ action: 'createComplaint', mobile: STATE.user.mobile, userName: STATE.user.name, topic, issue, priority });
  if (res.ok) { showToast('Logged: ' + res.code); loadComplaintsTab(); }
}

async function promptAddUpdate(code) {
  const remark = prompt(`Horizontal update likhein (${code}):`);
  if (!remark) return;
  const nextFollowUp = prompt('Next follow-up time (optional, jaise "Kal 11 AM"):') || '';
  const status = confirm('Kya isey RED (High Priority / Stuck) mark karna hai? OK = RED, Cancel = YELLOW') ? 'RED' : 'YELLOW';
  const res = await apiCall({ action: 'addComplaintUpdate', code, remark, nextFollowUp, status, userName: STATE.user.name });
  if (res.ok) { showToast('Update added'); loadComplaintsTab(); }
}

async function promptTagUser(code, existing) {
  const mobiles = prompt(`Admin Tag — 10-digit mobiles comma se likhein (${code}):`, existing);
  if (mobiles === null) return;
  const res = await apiCall({ action: 'tagComplaintUsers', role: STATE.user.role, code, taggedMobiles: mobiles });
  if (res.ok) { showToast('Users tagged'); loadComplaintsTab(); }
}

async function promptCloseQuery(code) {
  const reason = prompt(`Close Reason (${code}):\nType: Closed / Acknowledgement / Spam Call / Not Useful`, 'Closed');
  if (!reason) return;
  const res = await apiCall({ action: 'closeComplaint', role: STATE.user.role, code, closeReason: reason });
  if (res.ok) { showToast(code + ' Closed (Green)'); loadComplaintsTab(); }
}
