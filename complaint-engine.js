function renderTextWithLinks(text) {
  const raw = String(text || '');
  const urlRegex = /(https?:\/\/[^\s<]+)/gi;
  return raw.replace(urlRegex, url => {
    const cleanUrl = url.replace(/[),.;]+$/, '');
    const isDrive = cleanUrl.includes('drive.google.com') || cleanUrl.includes('docs.google.com') || cleanUrl.includes('sheets.google.com');
    const label = isDrive ? '📄 Tap to Open File' : '🔗 Tap to Open Link';
    return `<a href="${cleanUrl}" target="_blank" rel="noopener noreferrer" class="btn-sm" style="display:inline-block; margin-top:4px; color:#b91c1c; border-color:#fecaca; background:#fef2f2;">${label}</a>`;
  });
}

async function loadComplaintsTab() {
  const el = document.getElementById('tabContent');
  el.innerHTML = '<p class="muted">Query & Complaint Desk load ho raha hai...</p>';
  const res = await apiCall({ action: 'getComplaints', mobile: STATE.user.mobile, role: STATE.user.role });
  if (!res.ok) { el.innerHTML = `<p class="msg-err">${res.error}</p>`; return; }

  const items = res.items || [];
  const isAdmin = STATE.user.role === 'ADMIN';

  el.innerHTML = `
    <div class="filter-bar">
      <input id="qTopic" placeholder="Topic / Hospital / Subject" />
      <input id="qDetail" placeholder="Problem / Call Detail" style="flex:1.4;" />
      <input id="qLink" placeholder="Drive / Doc Link (optional)" />
      <button type="button" class="btn-primary" style="width:auto; margin-top:0; padding:8px 14px;" onclick="submitNewComplaint()">+ Log Query</button>
    </div>

    <!-- Desktop Excel View -->
    <div class="excel-wrap">
      <table class="excel-table">
        <thead>
          <tr>
            <th>Code</th>
            <th>Status</th>
            <th>Topic / Detail</th>
            <th>Updates</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${items.map(c => {
            const stClass = c.status === 'CLOSED' || c.status === 'RESOLVED' ? 'st-GREEN' : (c.status === 'ESCALATED' ? 'st-RED' : 'st-YELLOW');
            const updatesHtml = (c.updates || []).map(u => `<div style="margin-bottom:4px;"><small class="muted">[${u.time || ''}]</small> ${renderTextWithLinks(u.text || u)}</div>`).join('');
            return `
              <tr>
                <td><b>#${c.code || c.id}</b></td>
                <td><span class="${stClass}">${c.status || 'OPEN'}</span></td>
                <td>
                  <b>${c.topic || ''}</b><br>
                  <div>${renderTextWithLinks(c.detail || '')}</div>
                </td>
                <td>${updatesHtml || '<span class="muted">-</span>'}</td>
                <td>
                  <div style="display:flex; flex-wrap:wrap; gap:4px;">
                    <button type="button" class="btn-sm" onclick="addQueryUpdate('${c.id}')">+ Update</button>
                    ${isAdmin ? `<button type="button" class="btn-sm" onclick="tagQueryUsers('${c.id}')">Tag</button>` : ''}
                    ${isAdmin && c.status !== 'CLOSED' ? `<button type="button" class="btn-sm" onclick="closeQueryItem('${c.id}')">Close</button>` : ''}
                  </div>
                </td>
              </tr>
            `;
          }).join('') || '<tr><td colspan="5">Koi query record nahi mila.</td></tr>'}
        </tbody>
      </table>
    </div>

    <!-- Mobile Card View -->
    <div class="mobile-cards">
      ${items.map(c => {
        const stClass = c.status === 'CLOSED' || c.status === 'RESOLVED' ? 'st-GREEN' : (c.status === 'ESCALATED' ? 'st-RED' : 'st-YELLOW');
        const updatesHtml = (c.updates || []).map(u => `<div style="margin-top:4px;"><small class="muted">[${u.time || ''}]</small> ${renderTextWithLinks(u.text || u)}</div>`).join('');
        return `
          <div class="m-card">
            <div class="m-card-top">
              <b>#${c.code || c.id}</b>
              <span class="${stClass}">${c.status || 'OPEN'}</span>
            </div>
            <div class="m-card-title">${c.topic || ''}</div>
            <div class="m-card-sub">${renderTextWithLinks(c.detail || '')}</div>
            ${updatesHtml ? `<div class="m-card-sub" style="border-top:1px solid #f1f5f9; padding-top:6px;">${updatesHtml}</div>` : ''}
            <div class="m-card-actions">
              <button type="button" class="btn-sm" onclick="addQueryUpdate('${c.id}')">+ Update</button>
              ${isAdmin ? `<button type="button" class="btn-sm" onclick="tagQueryUsers('${c.id}')">Tag</button>` : ''}
              ${isAdmin && c.status !== 'CLOSED' ? `<button type="button" class="btn-sm" onclick="closeQueryItem('${c.id}')">Close</button>` : ''}
            </div>
          </div>
        `;
      }).join('') || '<p class="muted">Koi query record nahi mila.</p>'}
    </div>
  `;
}

async function submitNewComplaint() {
  const topic = document.getElementById('qTopic').value.trim();
  const detailBase = document.getElementById('qDetail').value.trim();
  const linkVal = document.getElementById('qLink').value.trim();
  if (!topic && !detailBase) return showToast('Topic ya Detail likhein');

  const combinedDetail = linkVal ? `${detailBase ? detailBase + '\n' : ''}${linkVal}` : detailBase;
  const res = await apiCall({
    action: 'createComplaint',
    mobile: STATE.user.mobile,
    userName: STATE.user.name,
    topic,
    detail: combinedDetail
  });
  if (res.ok) { showToast('Query logged'); loadComplaintsTab(); }
  else showToast(res.error || 'Error');
}

async function addQueryUpdate(id) {
  const note = prompt('Update / Remark likhein:');
  if (!note) return;
  const refLink = prompt('Drive / Reference Link (optional, khaali chhod sakte hain):') || '';
  const finalText = refLink.trim() ? `${note.trim()} ${refLink.trim()}` : note.trim();
  const res = await apiCall({
    action: 'addComplaintUpdate',
    id,
    mobile: STATE.user.mobile,
    userName: STATE.user.name,
    text: finalText
  });
  if (res.ok) { showToast('Update added'); loadComplaintsTab(); }
}

async function tagQueryUsers(id) {
  const mobiles = prompt('Tag Mobiles (10-digit, comma se alag karein):');
  if (mobiles === null) return;
  const res = await apiCall({ action: 'tagComplaintUsers', id, role: STATE.user.role, taggedMobiles: mobiles });
  if (res.ok) { showToast('Users tagged'); loadComplaintsTab(); }
}

async function closeQueryItem(id) {
  const res = await apiCall({ action: 'closeComplaint', id, role: STATE.user.role, userName: STATE.user.name });
  if (res.ok) { showToast('Closed'); loadComplaintsTab(); }
}
