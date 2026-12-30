// =========================================================================
// UMBRELLA MASTER PORTAL — DATE-WISE QUERY & COMPLAINT DESK (v4.1 FULL)
// Features:
//   - Mobile Number + Link/Reference URL in Raise New Query / Complaint
//   - Desktop table clean (no duplicate mobile cards below table)
//   - Yesterday / Today / Tomorrow strip + Date picker + All (count)
//   - Cumulative counts + Select All Pending + A4 Landscape PDF export
//   - Latest-first horizontal updates + Tag picker + Update/FU + Close
// =========================================================================

let CMP_STATE = {
  cache: null,
  selectedDate: '',
  viewMode: 'day', // 'day' | 'all'
  subFilter: 'all', // 'all' | 'new' | 'solved' | 'updated' | 'followup'
  searchQuery: '',
  statusFilter: 'ALL',
  staffFilter: 'ALL',
  selectedKeys: new Set(),
  pendingTagMobs: [],
  activeRowIndex: null
};

function cmpEsc_(v) {
  return String(v === null || v === undefined ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cmpTodayIso_() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function cmpShiftIso_(iso, deltaDays) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return cmpTodayIso_();
  const dt = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + deltaDays, 6, 30, 0));
  return dt.toISOString().slice(0, 10);
}

function cmpFormatDisp_(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso || '—';
  const dt = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 6, 30, 0));
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

function cmpKey_(it) {
  return `${it.rowIndex || 0}::${it.code || ''}`;
}

function cmpCleanMob_(v) {
  return String(v || '').replace(/\D/g, '').slice(-10);
}

function cmpNormalizeUrl_(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  return 'https://' + s;
}

async function loadComplaintsTab() {
  const el = document.getElementById('tabContent');
  el.innerHTML = '<p class="muted">Complaint Desk load ho raha hai...</p>';

  if (STATE.user && isAdminRole_(STATE.user) && typeof ensureTagDirectory === 'function') {
    await ensureTagDirectory();
  }

  if (!CMP_STATE.selectedDate) CMP_STATE.selectedDate = cmpTodayIso_();

  const res = await apiCall({
    action: 'getComplaints',
    mobile: STATE.user.mobile,
    role: STATE.user.role,
    date: CMP_STATE.selectedDate
  });

  if (!res.ok) {
    el.innerHTML = `<div class="card msg-err">${cmpEsc_(res.error || 'Complaints load failed')}</div>`;
    return;
  }

  CMP_STATE.cache = res;
  renderComplaintsDesk_();
}

function cmpToggleNewForm(show) {
  const box = document.getElementById('cmpNewFormBox');
  if (!box) return;
  if (typeof show === 'boolean') box.classList.toggle('hidden', !show);
  else box.classList.toggle('hidden');
  if (!box.classList.contains('hidden')) {
    CMP_STATE.pendingTagMobs = [];
    const lbl = document.getElementById('cmpNewTagLbl');
    if (lbl) lbl.textContent = 'Tag Members';
    document.getElementById('cmpNewTopic')?.focus();
  }
}

function cmpPickNewTags() {
  if (typeof openTagPicker !== 'function') return;
  openTagPicker({
    title: 'Tag Team Members on Complaint',
    existingMobiles: CMP_STATE.pendingTagMobs,
    onSave: mobs => {
      CMP_STATE.pendingTagMobs = mobs;
      const lbl = document.getElementById('cmpNewTagLbl');
      if (lbl) lbl.textContent = mobs.length ? `${mobs.length} Tagged` : 'Tag Members';
    }
  });
}

async function cmpCreateComplaint() {
  const topicRaw = (document.getElementById('cmpNewTopic')?.value || '').trim();
  const callerMob = cmpCleanMob_(document.getElementById('cmpNewMobile')?.value || '');
  const linkRaw = cmpNormalizeUrl_(document.getElementById('cmpNewLink')?.value || '');
  const status = document.getElementById('cmpNewStatus')?.value || 'YELLOW';
  const followUpDate = (document.getElementById('cmpNewFollowUp')?.value || '').trim();
  const summaryRaw = (document.getElementById('cmpNewSummary')?.value || '').trim();

  if (!topicRaw && !summaryRaw && !linkRaw) {
    return showToast('Hospital / Topic, Link ya Issue details likhein');
  }

  const finalTopic = callerMob ? `${topicRaw || 'Query'} (${callerMob})` : topicRaw;
  const finalSummary = [summaryRaw, linkRaw ? `Link: ${linkRaw}` : ''].filter(Boolean).join('\n');

  const res = await apiCall({
    action: 'createComplaint',
    mobile: STATE.user.mobile,
    userName: STATE.user.name,
    role: STATE.user.role,
    topic: finalTopic,
    summary: finalSummary,
    status,
    followUpDate,
    taggedMobiles: CMP_STATE.pendingTagMobs.join(',')
  });

  if (!res.ok) return showToast(res.error || 'Save failed');

  showToast(`Saved ${res.code}`);
  CMP_STATE.pendingTagMobs = [];
  cmpToggleNewForm(false);
  await loadComplaintsTab();
}

function cmpDateStep(delta) {
  CMP_STATE.viewMode = 'day';
  CMP_STATE.selectedDate = cmpShiftIso_(CMP_STATE.selectedDate || cmpTodayIso_(), delta);
  loadComplaintsTab();
}

function cmpDatePick(val) {
  if (!val) return;
  CMP_STATE.viewMode = 'day';
  CMP_STATE.selectedDate = val;
  loadComplaintsTab();
}

function cmpSetViewMode(mode) {
  CMP_STATE.viewMode = mode;
  renderComplaintsDesk_();
}

function cmpSetSubFilter(f) {
  CMP_STATE.subFilter = f;
  renderComplaintsDesk_();
}

function cmpToggleSelect(key, checked) {
  if (checked) CMP_STATE.selectedKeys.add(key);
  else CMP_STATE.selectedKeys.delete(key);
  cmpSyncSelectionUI_();
}

function cmpSelectAllPending(items) {
  (items || []).forEach(it => {
    if (it.status !== 'GREEN') CMP_STATE.selectedKeys.add(cmpKey_(it));
  });
  renderComplaintsDesk_();
}

function cmpClearSelection() {
  CMP_STATE.selectedKeys.clear();
  renderComplaintsDesk_();
}

function cmpSyncSelectionUI_() {
  const lbl = document.getElementById('cmpSelCountLbl');
  if (lbl) lbl.textContent = `${CMP_STATE.selectedKeys.size} Selected`;
}

function cmpFilteredItems_() {
  const c = CMP_STATE.cache || {};
  const all = Array.isArray(c.items) ? c.items : [];
  const q = (CMP_STATE.searchQuery || '').trim().toLowerCase();
  const st = CMP_STATE.statusFilter || 'ALL';
  const staff = CMP_STATE.staffFilter || 'ALL';
  const selDate = CMP_STATE.selectedDate || c.todayIst || cmpTodayIso_();

  const matchesSearchAndMeta = it => {
    if (st !== 'ALL' && it.status !== st) return false;
    if (staff !== 'ALL' && it.createdByMobile !== staff && !(it.taggedMobiles || []).includes(staff)) return false;
    if (!q) return true;
    const hay = [
      it.code, it.topic, it.summary, it.createdByName, it.createdByMobile,
      (it.taggedMobiles || []).join(','),
      ...(it.updates || []).map(u => u.text)
    ].join(' ').toLowerCase();
    return hay.includes(q);
  };

  const base = all.filter(matchesSearchAndMeta);
  if (CMP_STATE.viewMode === 'all') {
    return { todayItems: base, backlogItems: [], allFiltered: base };
  }

  const isDayMatch = it => {
    if (CMP_STATE.subFilter === 'solved') return it.status === 'GREEN' && it.effectiveClosedDate === selDate;
    if (CMP_STATE.subFilter === 'updated') return it.lastUpdatedDate === selDate && it.createdDate !== selDate;
    if (CMP_STATE.subFilter === 'followup') return it.followUpDate === selDate && it.status !== 'GREEN';
    return it.createdDate === selDate;
  };

  const todayItems = base.filter(isDayMatch);
  const backlogItems = base.filter(it => it.status !== 'GREEN' && it.createdDate && it.createdDate < selDate && !todayItems.some(t => t.rowIndex === it.rowIndex));
  return { todayItems, backlogItems, allFiltered: base };
}

function cmpRenderSummaryWithLinks_(text) {
  const raw = String(text || '');
  const urlMatch = raw.match(/(https?:\/\/[^\s]+)/i);
  if (!urlMatch) return cmpEsc_(raw);
  const safeUrl = cmpEsc_(urlMatch[1]);
  const before = cmpEsc_(raw.slice(0, urlMatch.index));
  const after = cmpEsc_(raw.slice(urlMatch.index + urlMatch[1].length));
  return `${before}<a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="color:#b91c1c; font-weight:700; text-decoration:underline;">Open Link ↗</a>${after}`;
}

function cmpRenderRow_(it) {
  const key = cmpKey_(it);
  const checked = CMP_STATE.selectedKeys.has(key) ? 'checked' : '';
  const updList = Array.isArray(it.updates) ? it.updates : [];
  const latest = updList[0] || null;
  const older = updList.slice(1);
  const taggedTxt = (it.taggedMobiles || []).length ? it.taggedMobiles.join(', ') : '';

  const olderHtml = older.length
    ? `<div class="older-updates-box">${older.map(u => `
        <div style="border:1px solid #e2e8f0; border-radius:7px; padding:6px 8px; background:#f8fafc; font-size:11.5px;">
          <div style="font-weight:800; color:#475569; margin-bottom:2px;">Update_${cmpEsc_(u.order)}</div>
          <div>${cmpRenderSummaryWithLinks_(u.text)}</div>
        </div>
      `).join('')}</div>`
    : '<span class="muted">—</span>';

  return `
    <tr>
      <td><input type="checkbox" ${checked} onchange="cmpToggleSelect('${cmpEsc_(key)}', this.checked)" /></td>
      <td>
        <div><b>${cmpEsc_(it.createdDisplay || '—')}</b></div>
        ${it.lastUpdatedDisplay ? `<div class="muted" style="font-size:10.5px;">Upd: ${cmpEsc_(it.lastUpdatedDisplay)}</div>` : ''}
        ${it.followUpDate ? `<div style="margin-top:3px;"><span class="cmp-badge cmp-b-FU">FU: ${cmpEsc_(cmpFormatDisp_(it.followUpDate))}</span></div>` : ''}
        ${it.closedDisplay ? `<div class="muted" style="font-size:10.5px;">Cls: ${cmpEsc_(it.closedDisplay)}</div>` : ''}
      </td>
      <td>
        <span class="cmp-badge cmp-b-${cmpEsc_(it.status)}">${cmpEsc_(it.status)}</span>
        ${it.status !== 'GREEN' && it.pendingDays ? `<div class="alert-pill">${it.pendingDays}d old</div>` : ''}
      </td>
      <td>
        <div><b>${cmpEsc_(it.code)}</b> · <b>${cmpEsc_(it.topic)}</b></div>
        ${it.summary ? `<div style="margin-top:3px; color:#334155;">${cmpRenderSummaryWithLinks_(it.summary)}</div>` : ''}
        <div class="muted" style="font-size:11px; margin-top:3px;">By: ${cmpEsc_(it.createdByName || '—')}</div>
        ${taggedTxt ? `<div class="muted" style="font-size:10.5px;">Tagged: ${cmpEsc_(taggedTxt)}</div>` : ''}
      </td>
      <td>
        ${latest
          ? `<div style="border:1px solid #fecaca; background:#fff5f5; border-radius:7px; padding:6px 8px; font-size:11.5px;">
               <div style="font-weight:800; color:#991b1b; margin-bottom:2px;">LATEST UPDATE</div>
               <div>${cmpRenderSummaryWithLinks_(latest.text)}</div>
             </div>`
          : `<div style="border:1px solid #fecaca; background:#fff5f5; border-radius:7px; padding:6px 8px; font-size:11.5px;">
               <div style="font-weight:800; color:#991b1b;">LATEST UPDATE</div>
               <div class="muted">No updates yet</div>
             </div>`}
      </td>
      <td>${olderHtml}</td>
      <td>
        <div style="display:flex; flex-direction:column; gap:5px;">
          <button type="button" class="btn-sm" onclick="cmpOpenUpdateModal(${it.rowIndex})">💬 Update / FU</button>
          <button type="button" class="btn-sm" style="background:#fef9c3; border-color:#facc15;" onclick="cmpOpenTagModal(${it.rowIndex})">🏷️ Tag</button>
          ${it.status !== 'GREEN'
            ? `<button type="button" class="btn-sm" style="background:#dcfce7; border-color:#86efac; color:#166534;" onclick="cmpCloseComplaint(${it.rowIndex})">✓ Close</button>`
            : `<span class="cmp-badge cmp-b-GREEN">Closed</span>`}
        </div>
      </td>
    </tr>
  `;
}

function renderComplaintsDesk_() {
  const el = document.getElementById('tabContent');
  const c = CMP_STATE.cache || {};
  const ds = c.dateStrip || {};
  const selDate = CMP_STATE.selectedDate || c.todayIst || cmpTodayIso_();
  const yIso = (ds.yesterday && ds.yesterday.date) || cmpShiftIso_(c.todayIst || selDate, -1);
  const tIso = (ds.today && ds.today.date) || c.todayIst || cmpTodayIso_();
  const tmIso = (ds.tomorrow && ds.tomorrow.date) || cmpShiftIso_(c.todayIst || selDate, 1);
  const selSum = ds.selected || { received: 0, solved: 0, redOnDate: 0, yellowOnDate: 0, updated: 0, followUp: 0, cumOpenRed: 0, cumOpenYellow: 0, backlogTotal: 0 };
  const totalAllCount = (c.items || []).length;

  const { todayItems, backlogItems, allFiltered } = cmpFilteredItems_();
  const staffOptions = (c.staffList || []).map(s =>
    `<option value="${cmpEsc_(s.mobile)}" ${CMP_STATE.staffFilter === s.mobile ? 'selected' : ''}>${cmpEsc_(s.name)} (${cmpEsc_(s.mobile)})</option>`
  ).join('');

  el.innerHTML = `
    <div style="display:flex; flex-wrap:wrap; gap:10px; justify-content:space-between; align-items:center; margin-bottom:10px;">
      <div style="display:flex; flex-wrap:wrap; gap:8px;">
        <button type="button" class="btn-sm" onclick="CMP_STATE.subFilter='all'; cmpDatePick('${cmpEsc_(yIso)}')">◀ Kal (Yesterday) · ${cmpEsc_(cmpFormatDisp_(yIso))}</button>
        <button type="button" class="btn-danger-sm" onclick="CMP_STATE.subFilter='all'; cmpDatePick('${cmpEsc_(tIso)}')">↑ Aaj (Today) · ${cmpEsc_(cmpFormatDisp_(tIso))}</button>
        <button type="button" class="btn-sm" onclick="CMP_STATE.subFilter='followup'; cmpDatePick('${cmpEsc_(tmIso)}')">▶ Kal (Tomorrow) · ${cmpEsc_(cmpFormatDisp_(tmIso))}</button>
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center;">
        <button type="button" class="btn-sm" onclick="cmpDateStep(-1)">◀</button>
        <input type="date" style="width:auto; padding:5px 8px;" value="${cmpEsc_(selDate)}" onchange="cmpDatePick(this.value)" />
        <button type="button" class="btn-sm" onclick="cmpDateStep(1)">▶</button>
        <button type="button" class="btn-sm ${CMP_STATE.viewMode === 'day' ? 'tab-btn active' : ''}" onclick="cmpSetViewMode('day')">Day-Wise Log</button>
        <button type="button" class="btn-sm ${CMP_STATE.viewMode === 'all' ? 'tab-btn active' : ''}" onclick="cmpSetViewMode('all')">All (${totalAllCount})</button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">New (${cmpEsc_(cmpFormatDisp_(selDate))})</div><div class="kpi-val">${selSum.received || 0}</div><div class="kpi-sub">RED ${selSum.redOnDate || 0} · YEL ${selSum.yellowOnDate || 0}</div></div>
      <div class="kpi-card"><div class="kpi-label">Solved (Green)</div><div class="kpi-val">${selSum.solved || 0}</div><div class="kpi-sub">Closed on this date</div></div>
      <div class="kpi-card"><div class="kpi-label">Open Red (As of Date)</div><div class="kpi-val">${selSum.cumOpenRed || 0}</div><div class="kpi-sub">Cumulative unclosed RED</div></div>
      <div class="kpi-card"><div class="kpi-label">Open Yellow (As of Date)</div><div class="kpi-val">${selSum.cumOpenYellow || 0}</div><div class="kpi-sub">Cumulative unclosed YEL</div></div>
      <div class="kpi-card"><div class="kpi-label">Total Pending / Backlog</div><div class="kpi-val">${(selSum.cumOpenRed || 0) + (selSum.cumOpenYellow || 0)}</div><div class="kpi-sub">Prior backlog: ${selSum.backlogTotal || 0} · FU: ${selSum.followUp || 0}</div></div>
    </div>

    <div style="display:flex; flex-wrap:wrap; gap:8px; justify-content:space-between; align-items:center; margin-bottom:10px;">
      <div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center;">
        <button type="button" class="btn-sm" onclick="cmpSelectAllPending(${cmpEsc_(JSON.stringify(allFiltered))})">☑ Select All Pending</button>
        <button type="button" class="btn-sm" onclick="cmpClearSelection()">Clear</button>
        <span class="pill" id="cmpSelCountLbl">${CMP_STATE.selectedKeys.size} Selected</span>
      </div>
      <button type="button" class="btn-danger-sm" onclick="cmpExportSelectedPdf()">📄 Export Selected to Landscape PDF</button>
    </div>

    <div class="filter-bar">
      <input placeholder="Search #Code, hospital, mobile, link, issue, staff..." value="${cmpEsc_(CMP_STATE.searchQuery)}" oninput="CMP_STATE.searchQuery=this.value; renderComplaintsDesk_()" />
      <select onchange="CMP_STATE.statusFilter=this.value; renderComplaintsDesk_()">
        <option value="ALL" ${CMP_STATE.statusFilter === 'ALL' ? 'selected' : ''}>All Status</option>
        <option value="RED" ${CMP_STATE.statusFilter === 'RED' ? 'selected' : ''}>RED Only</option>
        <option value="YELLOW" ${CMP_STATE.statusFilter === 'YELLOW' ? 'selected' : ''}>YELLOW Only</option>
        <option value="GREEN" ${CMP_STATE.statusFilter === 'GREEN' ? 'selected' : ''}>GREEN / Closed</option>
      </select>
      <select onchange="CMP_STATE.staffFilter=this.value; renderComplaintsDesk_()">
        <option value="ALL">All Staff (Full Desk)</option>
        ${staffOptions}
      </select>
      <button type="button" class="btn-sm" onclick="loadComplaintsTab()">↻ Sync</button>
      <button type="button" class="btn-danger-sm" onclick="cmpToggleNewForm()">+ New Complaint</button>
    </div>

    <div id="cmpNewFormBox" class="card hidden" style="margin-bottom:12px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
        <strong>📝 Raise New Query / Complaint (Date Auto-Saved in IST)</strong>
        <button type="button" class="btn-sm" onclick="cmpToggleNewForm(false)">✕</button>
      </div>
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(190px, 1fr)); gap:8px;">
        <input id="cmpNewTopic" placeholder="Hospital / Client / Topic" />
        <input id="cmpNewMobile" type="tel" inputmode="numeric" maxlength="10" placeholder="Party / Caller Mobile (10-digit)" />
        <input id="cmpNewLink" type="url" placeholder="Link / Reference URL (Optional)" />
        <select id="cmpNewStatus">
          <option value="YELLOW">YELLOW (Normal / In Progress)</option>
          <option value="RED">RED (Urgent / Escalated)</option>
        </select>
        <input id="cmpNewFollowUp" type="date" title="Follow-Up Date (Optional)" />
        <button type="button" class="btn-sm" onclick="cmpPickNewTags()">🏷️ <span id="cmpNewTagLbl">Tag Members</span></button>
      </div>
      <textarea id="cmpNewSummary" rows="2" style="margin-top:8px;" placeholder="Issue summary / details..."></textarea>
      <div style="display:flex; gap:8px; margin-top:10px;">
        <button type="button" class="btn-danger-sm" onclick="cmpCreateComplaint()">✓ Save Query</button>
        <button type="button" class="btn-sm" onclick="cmpToggleNewForm(false)">Cancel</button>
      </div>
    </div>

    <div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:10px;">
      <button type="button" class="btn-sm ${CMP_STATE.subFilter === 'all' ? 'tab-btn active' : ''}" onclick="cmpSetSubFilter('all')">New (${selSum.received || 0})</button>
      <button type="button" class="btn-sm ${CMP_STATE.subFilter === 'solved' ? 'tab-btn active' : ''}" onclick="cmpSetSubFilter('solved')">Solved (${selSum.solved || 0})</button>
      <button type="button" class="btn-sm ${CMP_STATE.subFilter === 'updated' ? 'tab-btn active' : ''}" onclick="cmpSetSubFilter('updated')">Updated (${selSum.updated || 0})</button>
      <button type="button" class="btn-sm ${CMP_STATE.subFilter === 'followup' ? 'tab-btn active' : ''}" onclick="cmpSetSubFilter('followup')">Follow-Up (${selSum.followUp || 0})</button>
    </div>

    <div class="card" style="margin-bottom:14px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
        <strong>📌 ${CMP_STATE.viewMode === 'all' ? 'All Filtered Complaints' : `Is Din Aayi Complaints (${cmpEsc_(cmpFormatDisp_(selDate))})`}</strong>
        <span class="muted">${todayItems.length} shown</span>
      </div>
      ${todayItems.length ? `
        <div class="excel-wrap">
          <table class="excel-table">
            <thead>
              <tr>
                <th>Sel</th>
                <th>Date &amp; Time (IST)</th>
                <th>Priority</th>
                <th>Complaint (#Code)</th>
                <th>Latest Update</th>
                <th>Older Updates (Scroll →)</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>${todayItems.map(cmpRenderRow_).join('')}</tbody>
          </table>
        </div>
      ` : '<p class="muted" style="margin:6px 0;">Is view mein koi complaint nahi hai.</p>'}
    </div>

    ${CMP_STATE.viewMode === 'day' ? `
      <div class="card">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <strong>⏳ Carry-Over Open Backlog (Pending before ${cmpEsc_(cmpFormatDisp_(selDate))})</strong>
          <span class="muted">${backlogItems.length} pending</span>
        </div>
        ${backlogItems.length ? `
          <div class="excel-wrap">
            <table class="excel-table">
              <thead>
                <tr>
                  <th>Sel</th>
                  <th>Date &amp; Time (IST)</th>
                  <th>Priority</th>
                  <th>Complaint (#Code)</th>
                  <th>Latest Update</th>
                  <th>Older Updates (Scroll →)</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>${backlogItems.map(cmpRenderRow_).join('')}</tbody>
            </table>
          </div>
        ` : '<p class="muted" style="margin:6px 0;">Koi carry-over backlog nahi hai.</p>'}
      </div>
    ` : ''}

    <div class="mobile-cards"></div>
  `;
}

function cmpCloseModal_() {
  document.getElementById('cmpModalBg')?.remove();
  CMP_STATE.activeRowIndex = null;
}

function cmpOpenUpdateModal(rowIndex) {
  const it = ((CMP_STATE.cache && CMP_STATE.cache.items) || []).find(x => x.rowIndex === Number(rowIndex));
  if (!it) return;
  cmpCloseModal_();
  CMP_STATE.activeRowIndex = it.rowIndex;

  const bg = document.createElement('div');
  bg.id = 'cmpModalBg';
  bg.className = 'modal-backdrop';
  bg.innerHTML = `
    <div class="modal-card">
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <strong>💬 Update / Follow-Up — ${cmpEsc_(it.code)}</strong>
        <button type="button" class="btn-sm" onclick="cmpCloseModal_()">✕</button>
      </div>
      <div class="muted" style="font-size:12px; margin-top:4px;">${cmpEsc_(it.topic)} · Status: <b>${cmpEsc_(it.status)}</b></div>
      <label class="field-lbl">Update Message</label>
      <textarea id="cmpUpdMsg" rows="3" placeholder="Latest call / visit / resolution update..."></textarea>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <div>
          <label class="field-lbl">Next Status</label>
          <select id="cmpUpdStatus">
            <option value="">Keep (${cmpEsc_(it.status)})</option>
            <option value="YELLOW">YELLOW</option>
            <option value="RED">RED</option>
            <option value="GREEN">GREEN (Close)</option>
          </select>
        </div>
        <div>
          <label class="field-lbl">Follow-Up Date</label>
          <input id="cmpUpdFollowUp" type="date" value="${cmpEsc_(it.followUpDate || '')}" />
        </div>
      </div>
      <label class="field-lbl">Close Reason (if GREEN)</label>
      <input id="cmpUpdReason" value="${cmpEsc_(it.closeReason || '')}" placeholder="e.g. Resolved / Payment received" />
      <div style="display:flex; gap:8px; margin-top:12px;">
        <button type="button" class="btn-primary" style="flex:1; margin-top:0;" onclick="cmpSubmitUpdate('${cmpEsc_(it.code)}')">Save Update</button>
        <button type="button" class="btn-sm" onclick="cmpCloseModal_()">Cancel</button>
      </div>
    </div>
  `;
  document.body.appendChild(bg);
}

async function cmpSubmitUpdate(code) {
  const rowIndex = CMP_STATE.activeRowIndex;
  const message = (document.getElementById('cmpUpdMsg')?.value || '').trim();
  const nextStatus = document.getElementById('cmpUpdStatus')?.value || '';
  const followUpDate = (document.getElementById('cmpUpdFollowUp')?.value || '').trim();
  const closeReason = (document.getElementById('cmpUpdReason')?.value || '').trim();

  const res = await apiCall({
    action: 'addComplaintUpdate',
    rowIndex,
    code,
    mobile: STATE.user.mobile,
    userName: STATE.user.name,
    role: STATE.user.role,
    message,
    nextStatus,
    followUpDate,
    closeReason
  });
  if (!res.ok) return showToast(res.error || 'Update failed');
  cmpCloseModal_();
  showToast('Update saved');
  await loadComplaintsTab();
}

function cmpOpenTagModal(rowIndex) {
  const it = ((CMP_STATE.cache && CMP_STATE.cache.items) || []).find(x => x.rowIndex === Number(rowIndex));
  if (!it || typeof openTagPicker !== 'function') return;
  openTagPicker({
    title: `Tag Staff — ${it.code}`,
    existingMobiles: it.taggedMobiles || [],
    onSave: async mobs => {
      const res = await apiCall({
        action: 'tagComplaintUsers',
        rowIndex: it.rowIndex,
        code: it.code,
        taggedMobiles: mobs.join(','),
        mobile: STATE.user.mobile,
        role: STATE.user.role
      });
      if (!res.ok) return showToast(res.error || 'Tag failed');
      showToast('Tags updated');
      await loadComplaintsTab();
    }
  });
}

async function cmpCloseComplaint(rowIndex) {
  const it = ((CMP_STATE.cache && CMP_STATE.cache.items) || []).find(x => x.rowIndex === Number(rowIndex));
  if (!it) return;
  const reason = prompt(`Close ${it.code} — Reason:`, 'Resolved');
  if (reason === null) return;
  const res = await apiCall({
    action: 'closeComplaint',
    rowIndex: it.rowIndex,
    code: it.code,
    reason: reason.trim() || 'Resolved',
    mobile: STATE.user.mobile,
    role: STATE.user.role
  });
  if (!res.ok) return showToast(res.error || 'Close failed');
  showToast(`${it.code} closed`);
  await loadComplaintsTab();
}

function cmpExportSelectedPdf() {
  const items = ((CMP_STATE.cache && CMP_STATE.cache.items) || []).filter(it => CMP_STATE.selectedKeys.has(cmpKey_(it)));
  if (!items.length) return showToast('Pehle kam se kam 1 complaint select karein');

  const win = window.open('', '_blank');
  if (!win) return showToast('Popup blocked — allow popups for PDF export');

  const rowsHtml = items.map(it => `
    <tr>
      <td><b>${cmpEsc_(it.code)}</b></td>
      <td>${cmpEsc_(it.createdDisplay || '')}</td>
      <td>${cmpEsc_(it.status)}</td>
      <td><b>${cmpEsc_(it.topic)}</b><br/>${cmpEsc_(it.summary || '')}</td>
      <td>${cmpEsc_((it.updates && it.updates[0] && it.updates[0].text) || 'No updates yet')}</td>
      <td>${cmpEsc_(it.followUpDate ? cmpFormatDisp_(it.followUpDate) : '—')}</td>
    </tr>
  `).join('');

  win.document.write(`
    <!DOCTYPE html><html><head><title>Complaint Desk Export</title>
    <style>
      @page { size: A4 landscape; margin: 10mm; }
      body { font-family: system-ui, sans-serif; font-size: 11px; color: #0f172a; }
      table { width: 100%; border-collapse: collapse; }
      th, td { border: 1px solid #cbd5e1; padding: 6px; text-align: left; vertical-align: top; }
      th { background: #f1f5f9; }
    </style></head><body>
      <h3>Umbrella Complaint Desk — Selected Export (${items.length})</h3>
      <table>
        <thead><tr><th>Code</th><th>Date</th><th>Status</th><th>Complaint</th><th>Latest Update</th><th>Follow-Up</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <script>window.onload = () => { window.print(); };<\/script>
    </body></html>
  `);
  win.document.close();
}
