let COMPLAINTS_DATA = [];

function escapeHtml_(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderTextWithLinks(rawText) {
  const txt = String(rawText || '');
  const urlRegex = /(https?:\/\/[^\s<>"']+)/gi;
  let lastIndex = 0;
  let out = '';
  let match;

  while ((match = urlRegex.exec(txt)) !== null) {
    out += escapeHtml_(txt.slice(lastIndex, match.index));
    const cleanUrl = match[1].replace(/[.,;!?)]+$/, '');
    const trailing = match[1].slice(cleanUrl.length);
    const label = /drive\.google\.com|docs\.google\.com/i.test(cleanUrl)
      ? '📄 Tap to Open File'
      : '🔗 Tap to Open Link';
    out += ` <a href="${escapeHtml_(cleanUrl)}" target="_blank" rel="noopener noreferrer" class="btn-sm" style="background:#eff6ff; border-color:#93c5fd; color:#1d4ed8; font-weight:700; display:inline-block; margin:2px 0;">${label}</a>${escapeHtml_(trailing)}`;
    lastIndex = match.index + match[0].length;
  }

  out += escapeHtml_(txt.slice(lastIndex));
  return out;
}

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
      <input id="qIssue" placeholder="Problem / Call Detail" style="flex:1; min-width:180px;" />
      <input id="qLink" placeholder="Drive / Doc Link (optional)" style="min-width:170px;" />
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
      <td class="sticky-1"><span class="st-${c.status}">${c.status}</span><br><small class="muted">${escapeHtml_(c.closeReason || c.createdByName)}</small></td>
      <td class="sticky-2">${escapeHtml_(c.code)}</td>
      <td class="sticky-3">
        <b>${escapeHtml_(c.topic)}</b>: ${renderTextWithLinks(c.issue)}<br>
        <div style="margin-top:4px; display:flex; gap:4px; flex-wrap:wrap;">
          ${c.status !== 'GREEN' ? `<button class="btn-sm" onclick="promptAddUpdate('${c.code}')">+ Update</button>` : ''}
          ${isAdmin ? `<button class="btn-sm" onclick="promptTagUser('${c.code}', '${c.taggedMobiles.join(',')}')">Tag</button>` : ''}
          ${isAdmin && c.status !== 'GREEN' ? `<button class="btn-sm" style="background:#dcfce7;" onclick="promptCloseQuery('${c.code}')">Close (Green)</button>` : ''}
        </div>
      </td>`;
    for (let i = 0; i < maxUpd; i++) {
      row += `<td class="upd-cell">${renderTextWithLinks(c.updates[i] || '')}</td>`;
    }
    return row + `</tr>`;
  }).join('');

  document.getElementById('qTable').innerHTML = head + `<tbody>${body}</tbody>`;
}

async function submitNewComplaint() {
  const topic = document.getElementById('qTopic').value.trim();
  const issue = document.getElementById('qIssue').value.trim();
  const link = document.getElementById('qLink').value.trim();
  const priority = document.getElementById('qPrio').value;
  if (!topic || !issue) return showToast('Topic aur Issue dono likhein');
  const res = await apiCall({
    action: 'createComplaint',
    mobile: STATE.user.mobile,
    userName: STATE.user.name,
    topic,
    issue,
    link,
    priority
  });
  if (res.ok) {
    document.getElementById('qLink').value = '';
    showToast('Logged: ' + res.code);
    loadComplaintsTab();
  }
}

async function promptAddUpdate(code) {
  const remark = prompt(`Horizontal update likhein (${code}):`);
  if (!remark) return;
  const link = (prompt('Drive / Reference Link (optional, khaali chhod sakte hain):') || '').trim();
  const nextFollowUp = prompt('Next follow-up time (optional, jaise "Kal 11 AM"):') || '';
  const status = confirm('Kya isey RED (High Priority / Stuck) mark karna hai? OK = RED, Cancel = YELLOW') ? 'RED' : 'YELLOW';
  const res = await apiCall({
    action: 'addComplaintUpdate',
    code,
    remark,
    link,
    nextFollowUp,
    status,
    userName: STATE.user.name
  });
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
