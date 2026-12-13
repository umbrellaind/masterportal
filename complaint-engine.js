let COMPLAINTS_DATA = [];

function renderTextWithLinks(text) {
  const raw = String(text || '').replace(/^\[\]\s*/, '').trim();
  if (!raw || raw === '[]') return '';
  const urlRegex = /(https?:\/\/[^\s<]+)/gi;
  return raw.replace(urlRegex, url => {
    const cleanUrl = url.replace(/[),.;]+$/, '');
    const isDrive = cleanUrl.includes('drive.google.com') || cleanUrl.includes('docs.google.com') || cleanUrl.includes('sheets.google.com');
    const label = isDrive ? '📄 Tap to Open File' : '🔗 Tap to Open Link';
    return `<a href="${cleanUrl}" target="_blank" rel="noopener noreferrer" class="btn-sm" style="display:inline-block; margin-top:4px; color:#b91c1c; border-color:#fecaca; background:#fef2f2;">${label}</a>`;
  });
}

function formatCodeDisplay(code) {
  const s = String(code || '').trim().replace(/^#+/, '');
  return s ? '#' + s : '';
}

function formatTaggedNames(mobiles) {
  const list = mobiles || [];
  if (!list.length) return '';
  const dir = STATE.tagDirectory || [];
  return list.map(m => {
    const u = dir.find(x => x.mobile === m);
    return u ? `${u.name} (${m})` : m;
  }).join(', ');
}

async function loadComplaintsTab() {
  const el = document.getElementById('tabContent');
  el.innerHTML = '<p class="muted">Query Desk load ho raha hai...</p>';
  if (STATE.user.role === 'ADMIN') await ensureTagDirectory();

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
      <input id="qLink" placeholder="Drive / Doc Link (optional)" />
      <select id="qPrio"><option value="YELLOW">Yellow (Running)</option><option value="RED">Red (Urgent/Stuck)</option></select>
      <button type="button" class="btn-primary" style="width:auto; padding:8px 14px;" onclick="submitNewComplaint()">+ Log Query</button>
    </div>

    <div class="filter-bar">
      <input id="qSearch" placeholder="Search #Code or Hospital..." oninput="renderComplaintTable()" />
      <select id="qStatusFilter" onchange="renderComplaintTable()">
        <option value="">All Status</option><option value="RED">🔴 Red Only</option><option value="YELLOW">🟡 Yellow Only</option><option value="GREEN">🟢 Green Only</option>
      </select>
    </div>

    <div class="excel-wrap"><table class="excel-table" id="qTable"></table></div>
    <div class="mobile-cards" id="qMobileCards"></div>
  `;
  renderComplaintTable();
}

function renderComplaintTable() {
  const q = (document.getElementById('qSearch')?.value || '').toLowerCase();
  const st = document.getElementById('qStatusFilter')?.value || '';
  const isAdmin = STATE.user.role === 'ADMIN';

  const list = COMPLAINTS_DATA.filter(c => {
    const dispCode = formatCodeDisplay(c.code);
    if (st && c.status !== st) return false;
    if (q && !(dispCode.toLowerCase().includes(q) || String(c.topic || '').toLowerCase().includes(q) || String(c.issue || '').toLowerCase().includes(q))) return false;
    return true;
  });

  const maxUpd = Math.max(3, ...list.map(c => (c.updates || []).length));
  let head = `<thead><tr>
    <th class="sticky-1">Status</th>
    <th class="sticky-2">Code</th>
    <th class="sticky-3">Topic / Issue & Actions</th>`;
  for (let i = 1; i <= maxUpd; i++) head += `<th>Update ${i} →</th>`;
  head += `</tr></thead>`;

  const body = list.map(c => {
    const dispCode = formatCodeDisplay(c.code);
    const updList = (c.updates || []).filter(u => String(u || '').trim() && String(u || '').trim() !== '[]');
    const tagNames = formatTaggedNames(c.taggedMobiles);
    let row = `<tr>
      <td class="sticky-1"><span class="st-${c.status}">${c.status}</span><br><small class="muted">${c.closeReason || c.createdByName}</small></td>
      <td class="sticky-2">${dispCode}</td>
      <td class="sticky-3">
        <b>${c.topic || ''}</b>${c.issue ? ': ' + renderTextWithLinks(c.issue) : ''}
        ${tagNames ? `<br><small style="color:#1e40af; font-weight:600;">🏷️ Tagged: ${tagNames}</small>` : ''}
        <div style="margin-top:4px; display:flex; gap:4px; flex-wrap:wrap;">
          ${c.status !== 'GREEN' ? `<button type="button" class="btn-sm" onclick="promptAddUpdate('${dispCode}', ${c.rowIndex || 0})">+ Update</button>` : ''}
          ${isAdmin ? `<button type="button" class="btn-sm" onclick="promptTagUser('${dispCode}', '${(c.taggedMobiles || []).join(',')}', ${c.rowIndex || 0})">🏷️ Tag</button>` : ''}
          ${isAdmin && c.status !== 'GREEN' ? `<button type="button" class="btn-sm" style="background:#dcfce7;" onclick="promptCloseQuery('${dispCode}', ${c.rowIndex || 0})">Close (Green)</button>` : ''}
        </div>
      </td>`;
    for (let i = 0; i < maxUpd; i++) {
      row += `<td class="upd-cell">${renderTextWithLinks(updList[i] || '')}</td>`;
    }
    return row + `</tr>`;
  }).join('');

  document.getElementById('qTable').innerHTML = head + `<tbody>${body}</tbody>`;

  const mEl = document.getElementById('qMobileCards');
  if (mEl) {
    mEl.innerHTML = list.map(c => {
      const dispCode = formatCodeDisplay(c.code);
      const updList = (c.updates || []).filter(u => String(u || '').trim() && String(u || '').trim() !== '[]');
      const tagNames = formatTaggedNames(c.taggedMobiles);
      return `
        <div class="m-card">
          <div class="m-card-top">
            <b>${dispCode} · <small class="muted">${c.closeReason || c.createdByName}</small></b>
            <span class="st-${c.status}">${c.status}</span>
          </div>
          <div class="m-card-title">${c.topic || ''}</div>
          ${c.issue ? `<div class="m-card-sub">${renderTextWithLinks(c.issue)}</div>` : ''}
          ${tagNames ? `<div class="m-card-sub" style="color:#1e40af; font-weight:600;">🏷️ Tagged: ${tagNames}</div>` : ''}
          ${updList.length ? `<div class="m-card-sub" style="border-top:1px solid #f1f5f9; padding-top:6px;">${updList.map(u => `<div style="margin-top:4px;">• ${renderTextWithLinks(u)}</div>`).join('')}</div>` : ''}
          <div class="m-card-actions">
            ${c.status !== 'GREEN' ? `<button type="button" class="btn-sm" onclick="promptAddUpdate('${dispCode}', ${c.rowIndex || 0})">+ Update</button>` : ''}
            ${isAdmin ? `<button type="button" class="btn-sm" onclick="promptTagUser('${dispCode}', '${(c.taggedMobiles || []).join(',')}', ${c.rowIndex || 0})">🏷️ Tag</button>` : ''}
            ${isAdmin && c.status !== 'GREEN' ? `<button type="button" class="btn-sm" style="background:#dcfce7;" onclick="promptCloseQuery('${dispCode}', ${c.rowIndex || 0})">Close (Green)</button>` : ''}
          </div>
        </div>
      `;
    }).join('') || '<p class="muted">Koi query record nahi mila.</p>';
  }
}

async function submitNewComplaint() {
  const topic = document.getElementById('qTopic').value.trim();
  const issueBase = document.getElementById('qIssue').value.trim();
  const linkVal = document.getElementById('qLink').value.trim();
  const priority = document.getElementById('qPrio').value;
  if (!topic && !issueBase) return showToast('Topic ya Issue likhein');

  const issue = linkVal ? `${issueBase ? issueBase + ' ' : ''}${linkVal}` : issueBase;
  const res = await apiCall({ action: 'createComplaint', mobile: STATE.user.mobile, userName: STATE.user.name, topic, issue, priority });
  if (res.ok) { showToast('Logged: ' + res.code); loadComplaintsTab(); }
  else showToast(res.error || 'Error');
}

async function promptAddUpdate(code, rowIndex) {
  const remark = prompt(`Horizontal update likhein (${code}):`);
  if (!remark) return;
  const refLink = prompt('Drive / Reference Link (optional, khaali chhod sakte hain):') || '';
  const nextFollowUp = prompt('Next follow-up time (optional, jaise "Kal 11 AM"):') || '';
  const status = confirm('Kya isey RED (High Priority / Stuck) mark karna hai? OK = RED, Cancel = YELLOW') ? 'RED' : 'YELLOW';
  const fullRemark = refLink.trim() ? `${remark.trim()} ${refLink.trim()}` : remark.trim();
  const res = await apiCall({ action: 'addComplaintUpdate', code, rowIndex, remark: fullRemark, nextFollowUp, status, userName: STATE.user.name });
  if (res.ok) { showToast('Update added'); loadComplaintsTab(); }
  else showToast(res.error || 'Update failed');
}

function promptTagUser(code, existing, rowIndex) {
  openTagPicker({
    title: 'Tag Users in Query ' + code,
    existingMobiles: existing,
    onSave: async selectedMobs => {
      const res = await apiCall({
        action: 'tagComplaintUsers',
        role: STATE.user.role,
        code,
        rowIndex,
        taggedMobiles: selectedMobs.join(',')
      });
      if (res.ok) { showToast('Users tagged'); loadComplaintsTab(); }
      else showToast(res.error || 'Tag failed');
    }
  });
}

async function promptCloseQuery(code, rowIndex) {
  const reason = prompt(`Close Reason (${code}):\nType: Closed / Acknowledgement / Spam Call / Not Useful`, 'Closed');
  if (!reason) return;
  const res = await apiCall({ action: 'closeComplaint', role: STATE.user.role, code, rowIndex, closeReason: reason });
  if (res.ok) { showToast(code + ' Closed (Green)'); loadComplaintsTab(); }
  else showToast(res.error || 'Close failed');
}
