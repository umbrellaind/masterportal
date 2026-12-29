// =========================================================================
// UMBRELLA MASTER PORTAL — DATE-WISE QUERY & COMPLAINT DESK FRONTEND (v4 FINAL)
// Features:
//   - Row Order: Checkbox | Date & Time (IST) | Priority | Complaint (#Code)
//                | Latest Update | Older Updates (Horizontal Scroll Right ->) | Actions
//   - Sheet Query_Desk stays append-only (Update_1..N); UI reverses display order
//   - Selected-Date KPIs: New on Date | Solved | Open RED (Cumulative) | Open YELLOW (Cumulative) | Open Carry-Over
//   - Separate Carry-Over Backlog section (unresolved RED/YELLOW from earlier dates)
//   - Cross-date Multi-Select + Select All Pending (skips GREEN by default)
//   - A4 Landscape Printable Follow-Up PDF with full update trail + handwritten boxes
// =========================================================================

let CMP_STATE = {
  cache: null,
  selectedDate: '',
  viewMode: 'day',          // 'day' | 'daywise' | 'all'
  daySubTab: 'logged',      // 'logged' | 'solved' | 'updated' | 'followup'
  statusFilter: 'ALL',      // 'ALL' | 'RED' | 'YELLOW' | 'GREEN'
  staffFilter: '',
  searchQuery: '',
  newTaggedMobs: [],
  activeModalRow: null,
  selectedKeys: [],         // cross-date selection keys ("rowIndex::code")
  pdfIncludeAllUpdates: true,
  pdfInstruction: 'Kripya in pending complaints ka likhit update / next date aur sign ke saath wapas dein.'
};

function cmpInjectStyles_() {
  if (document.getElementById('cmp-v4-styles')) return;
  const st = document.createElement('style');
  st.id = 'cmp-v4-styles';
  st.textContent = `
    .cmp-strip { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-bottom:10px; }
    .cmp-day-pill {
      display:flex; flex-direction:column; align-items:flex-start; gap:2px;
      padding:8px 12px; border:1px solid #cbd5e1; border-radius:10px; background:#fff;
      cursor:pointer; min-width:154px; text-align:left; transition:all .15s ease;
    }
    .cmp-day-pill:hover { border-color:#b91c1c; background:#fef2f2; }
    .cmp-day-pill.active { border-color:#b91c1c; background:#b91c1c; color:#fff; box-shadow:0 2px 8px rgba(185,28,28,.22); }
    .cmp-day-pill .p-title { font-size:13px; font-weight:700; }
    .cmp-day-pill .p-sub { font-size:11px; opacity:.9; display:flex; gap:6px; flex-wrap:wrap; }
    .cmp-day-nav { display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-left:auto; }
    .cmp-day-nav input[type="date"] { padding:6px 8px; border:1px solid #cbd5e1; border-radius:8px; font-size:13px; background:#fff; }

    .cmp-kpi-row { display:grid; grid-template-columns:repeat(auto-fit, minmax(145px, 1fr)); gap:8px; margin-bottom:10px; }
    .cmp-kpi {
      background:#fff; border:1px solid #e2e8f0; border-radius:10px; padding:10px 12px;
      cursor:pointer; transition:border-color .15s;
    }
    .cmp-kpi:hover { border-color:#94a3b8; }
    .cmp-kpi .k-lbl { font-size:11px; font-weight:700; color:#64748b; text-transform:uppercase; }
    .cmp-kpi .k-val { font-size:22px; font-weight:800; color:#0f172a; line-height:1.25; margin-top:2px; }
    .cmp-kpi .k-note { font-size:11px; color:#64748b; margin-top:2px; }
    .cmp-kpi.red { border-left:4px solid #dc2626; }
    .cmp-kpi.yel { border-left:4px solid #d97706; }
    .cmp-kpi.grn { border-left:4px solid #16a34a; }
    .cmp-kpi.blu { border-left:4px solid #2563eb; }
    .cmp-kpi.amb { border-left:4px solid #9333ea; background:#faf5ff; }

    .cmp-sel-bar {
      display:flex; flex-wrap:wrap; gap:8px; align-items:center; justify-content:space-between;
      background:#f8fafc; border:1px solid #cbd5e1; border-radius:10px; padding:8px 12px; margin-bottom:10px;
    }
    .cmp-sel-left { display:flex; flex-wrap:wrap; gap:6px; align-items:center; }
    .cmp-sel-right { display:flex; flex-wrap:wrap; gap:6px; align-items:center; }

    .cmp-subtabs { display:flex; flex-wrap:wrap; gap:6px; margin:8px 0; align-items:center; }
    .cmp-stab {
      padding:6px 12px; border-radius:999px; border:1px solid #cbd5e1; background:#fff;
      font-size:12px; font-weight:700; cursor:pointer; color:#334155;
    }
    .cmp-stab.active { background:#0f172a; border-color:#0f172a; color:#fff; }

    .cmp-new-box { background:#fff; border:1px solid #fecaca; border-radius:10px; padding:12px; margin-bottom:12px; }
    .cmp-new-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(170px, 1fr)); gap:8px; margin-top:8px; }
    .cmp-new-grid input, .cmp-new-grid select, .cmp-new-grid textarea {
      width:100%; box-sizing:border-box; padding:8px; border:1px solid #cbd5e1; border-radius:7px; font-size:13px;
    }

    .cmp-sec-head {
      display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;
      margin:14px 0 6px; padding:7px 10px; background:#f8fafc; border-left:4px solid #b91c1c; border-radius:6px;
      font-size:13px; font-weight:800; color:#1e293b;
    }
    .cmp-sec-head.backlog { background:#fffbeb; border-left-color:#d97706; color:#92400e; }

    .cmp-badge { display:inline-block; padding:2px 7px; border-radius:999px; font-size:11px; font-weight:700; }
    .cmp-b-RED { background:#fee2e2; color:#991b1b; }
    .cmp-b-YELLOW { background:#fef3c7; color:#92400e; }
    .cmp-b-GREEN { background:#dcfce7; color:#166534; }
    .cmp-b-AGE { background:#ffedd5; color:#9a3412; margin-left:4px; }
    .cmp-b-FU { background:#dbeafe; color:#1e40af; }

    .cmp-latest-box {
      background:#fef2f2; border:1px solid #fecaca; border-left:3px solid #b91c1c;
      border-radius:7px; padding:6px 8px; font-size:11px; line-height:1.35; min-width:190px; max-width:250px;
    }
    .cmp-latest-box.grn { background:#f0fdf4; border-color:#bbf7d0; border-left-color:#16a34a; }
    .cmp-latest-box.yel { background:#fffbeb; border-color:#fde68a; border-left-color:#d97706; }
    .cmp-latest-lbl { font-size:10px; font-weight:800; text-transform:uppercase; color:#991b1b; margin-bottom:2px; }
    .cmp-latest-box.grn .cmp-latest-lbl { color:#166534; }
    .cmp-latest-box.yel .cmp-latest-lbl { color:#92400e; }

    .cmp-older-rail {
      display:flex; flex-direction:row; gap:6px; overflow-x:auto; max-width:340px; padding-bottom:4px;
    }
    .cmp-older-chip {
      flex:0 0 175px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:7px;
      padding:5px 7px; font-size:11px; line-height:1.3; color:#334155;
    }
    .cmp-older-chip small { display:block; font-size:10px; color:#64748b; font-weight:700; margin-bottom:2px; }

    .cmp-link { color:#1d4ed8; font-weight:700; text-decoration:underline; word-break:break-word; }

    .cmp-modal-bg {
      position:fixed; inset:0; background:rgba(15,23,42,.55); z-index:9999;
      display:flex; align-items:center; justify-content:center; padding:12px;
    }
    .cmp-modal {
      background:#fff; border-radius:12px; width:100%; max-width:540px; padding:16px;
      max-height:90vh; overflow-y:auto; box-shadow:0 20px 45px rgba(15,23,42,.28);
    }
    .cmp-modal label { display:block; font-size:12px; font-weight:700; color:#334155; margin:8px 0 3px; }
    .cmp-modal input, .cmp-modal select, .cmp-modal textarea {
      width:100%; box-sizing:border-box; padding:8px; border:1px solid #cbd5e1; border-radius:7px; font-size:13px;
    }

    /* PRINT / LANDSCAPE PDF PREVIEW */
    .cmp-print-overlay {
      position:fixed; inset:0; background:rgba(15,23,42,.72); z-index:10000;
      overflow-y:auto; padding:16px;
    }
    .cmp-print-toolbar {
      max-width:1160px; margin:0 auto 12px; background:#0f172a; color:#fff;
      padding:12px 16px; border-radius:10px; display:flex; flex-wrap:wrap; gap:10px; align-items:center; justify-content:space-between;
    }
    .cmp-print-sheet {
      max-width:1160px; margin:0 auto; background:#fff; padding:22px 24px; border-radius:10px;
      color:#0f172a; box-shadow:0 20px 50px rgba(0,0,0,.35);
    }
    .cmp-pdf-hdr { display:flex; justify-content:space-between; align-items:flex-start; border-bottom:3px solid #b91c1c; padding-bottom:10px; margin-bottom:10px; }
    .cmp-pdf-brand { font-size:19px; font-weight:900; color:#b91c1c; }
    .cmp-pdf-tag { font-size:12px; color:#475569; font-style:italic; }
    .cmp-pdf-meta { text-align:right; font-size:12px; color:#334155; }
    .cmp-pdf-summary { background:#f8fafc; border:1px solid #cbd5e1; border-radius:7px; padding:7px 12px; font-size:12px; font-weight:700; margin-bottom:10px; }
    .cmp-pdf-table { width:100%; border-collapse:collapse; font-size:11.5px; }
    .cmp-pdf-table th, .cmp-pdf-table td { border:1px solid #94a3b8; padding:8px; vertical-align:top; text-align:left; }
    .cmp-pdf-table th { background:#f1f5f9; font-weight:800; color:#0f172a; }
    .cmp-hand-lines { margin-top:2px; }
    .cmp-hand-line { border-bottom:1px solid #94a3b8; height:18px; margin-bottom:4px; }
    .cmp-hand-meta { display:flex; justify-content:space-between; font-size:10px; color:#475569; margin-top:6px; }
    .cmp-pdf-ftr { display:flex; justify-content:space-between; flex-wrap:wrap; gap:12px; margin-top:14px; padding-top:10px; border-top:1px solid #cbd5e1; font-size:11.5px; }

    @media print {
      @page { size: A4 landscape; margin: 10mm; }
      body * { visibility: hidden !important; }
      .cmp-print-overlay, .cmp-print-overlay * { visibility: visible !important; }
      .cmp-print-overlay { position: static !important; background: #fff !important; padding: 0 !important; overflow: visible !important; }
      .cmp-print-toolbar { display: none !important; }
      .cmp-print-sheet { box-shadow: none !important; border-radius: 0 !important; max-width: 100% !important; padding: 0 !important; }
      .cmp-pdf-table tr { break-inside: avoid; page-break-inside: avoid; }
    }
  `;
  document.head.appendChild(st);
}

function cmpEsc_(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function cmpLinkify_(s) {
  const safe = cmpEsc_(s);
  return safe.replace(/(https?:\/\/[^\s<]+)/g, url => `<a href="${url}" target="_blank" rel="noopener noreferrer" class="cmp-link">Open Link ↗</a>`);
}

function cmpKey_(it) { return `${it.rowIndex}::${it.code}`; }
function cmpIsSelected_(it) { return CMP_STATE.selectedKeys.includes(cmpKey_(it)); }

function cmpToggleSelect(rowIndex, code) {
  const k = `${rowIndex}::${code}`;
  const idx = CMP_STATE.selectedKeys.indexOf(k);
  if (idx > -1) CMP_STATE.selectedKeys.splice(idx, 1);
  else CMP_STATE.selectedKeys.push(k);
  cmpUpdateSelCountLbl_();
}

function cmpSelectAllPendingCurrent() {
  const rows = cmpCurrentVisibleRows_();
  const pendingKeys = rows.filter(it => it.status !== 'GREEN').map(cmpKey_);
  const set = new Set(CMP_STATE.selectedKeys);
  pendingKeys.forEach(k => set.add(k));
  CMP_STATE.selectedKeys = Array.from(set);
  renderComplaintsDeskBody_();
  cmpUpdateSelCountLbl_();
  showToast(`${pendingKeys.length} pending complaints selected`);
}

function cmpClearSelection() {
  CMP_STATE.selectedKeys = [];
  renderComplaintsDeskBody_();
  cmpUpdateSelCountLbl_();
}

function cmpUpdateSelCountLbl_() {
  const lbl = document.getElementById('cmpSelCountLbl');
  if (lbl) lbl.textContent = `${CMP_STATE.selectedKeys.length} Selected`;
}

function cmpShiftDateStr_(isoYmd, deltaDays) {
  const m = String(isoYmd || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return isoYmd;
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + deltaDays, 6, 30, 0));
  return dt.toISOString().slice(0, 10);
}

function cmpFmtShort_(isoYmd) {
  const m = String(isoYmd || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return isoYmd || '—';
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 6, 30, 0));
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', timeZone: 'Asia/Kolkata' });
}

function cmpFmtFull_(isoYmd) {
  const m = String(isoYmd || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return isoYmd || '—';
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 6, 30, 0));
  return dt.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

function cmpScopedItems_() {
  const items = (CMP_STATE.cache && CMP_STATE.cache.items) || [];
  const q = CMP_STATE.searchQuery.trim().toLowerCase();
  const staffMob = CMP_STATE.staffFilter;
  return items.filter(it => {
    if (staffMob && it.createdByMobile !== staffMob && !(it.taggedMobiles || []).includes(staffMob)) return false;
    if (q) {
      const hay = [
        it.code, it.topic, it.summary, it.createdByName, it.createdByMobile,
        it.createdDisplay, it.status, (it.taggedMobiles || []).join(','),
        (it.updates || []).map(u => u.text).join(' ')
      ].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function cmpCalcStats_(items, dateIso, todayIso) {
  let received = 0, solved = 0, redOnDate = 0, yellowOnDate = 0, updated = 0, followUp = 0;
  let cumOpenTotal = 0, cumOpenRed = 0, cumOpenYellow = 0, backlogBefore = 0;
  const refDate = dateIso <= todayIso ? dateIso : todayIso;

  items.forEach(it => {
    if (it.createdDate === dateIso) {
      received++;
      if (it.status === 'RED') redOnDate++;
      else if (it.status === 'YELLOW') yellowOnDate++;
    }
    if (it.status === 'GREEN' && it.effectiveClosedDate === dateIso) solved++;
    if (it.lastUpdatedDate === dateIso && it.createdDate !== dateIso) updated++;
    if (it.followUpDate === dateIso && it.status !== 'GREEN') followUp++;

    const isOpenAsOf = it.createdDate && it.createdDate <= refDate &&
      (it.status !== 'GREEN' || (it.effectiveClosedDate && it.effectiveClosedDate > refDate));
    if (isOpenAsOf) {
      cumOpenTotal++;
      if (it.status === 'RED') cumOpenRed++;
      else cumOpenYellow++;
      if (it.createdDate < refDate) backlogBefore++;
    }
  });
  return { received, solved, redOnDate, yellowOnDate, updated, followUp, cumOpenTotal, cumOpenRed, cumOpenYellow, backlogTotal: backlogBefore };
}

function cmpCurrentVisibleRows_() {
  const c = CMP_STATE.cache;
  if (!c) return [];
  const scoped = cmpScopedItems_();
  const statusMatch = it => CMP_STATE.statusFilter === 'ALL' || it.status === CMP_STATE.statusFilter;
  if (CMP_STATE.viewMode === 'all') return scoped.filter(statusMatch);
  const d = CMP_STATE.selectedDate;
  const refDate = d <= c.todayIst ? d : c.todayIst;
  const loggedList = scoped.filter(it => it.createdDate === d && statusMatch(it));
  const solvedList = scoped.filter(it => it.status === 'GREEN' && it.effectiveClosedDate === d && statusMatch(it));
  const updatedList = scoped.filter(it => it.lastUpdatedDate === d && it.createdDate !== d && statusMatch(it));
  const fuList = scoped.filter(it => it.followUpDate === d && it.status !== 'GREEN' && statusMatch(it));
  const backlogList = scoped.filter(it => it.status !== 'GREEN' && it.createdDate && it.createdDate < refDate && statusMatch(it));

  let active = loggedList;
  if (CMP_STATE.daySubTab === 'solved') active = solvedList;
  else if (CMP_STATE.daySubTab === 'updated') active = updatedList;
  else if (CMP_STATE.daySubTab === 'followup') active = fuList;

  const seen = new Set();
  return [...active, ...backlogList].filter(it => {
    const k = cmpKey_(it);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function cmpFormatTaggedNames_(mobs) {
  if (!mobs || !mobs.length) return '—';
  const dir = STATE.tagDirectory || [];
  return mobs.map(m => {
    const u = dir.find(x => x.mobile === m);
    return u ? `${cmpEsc_(u.name)} <small class="muted">(${cmpEsc_(m)})</small>` : cmpEsc_(m);
  }).join(', ');
}

async function loadComplaintsTab() {
  cmpInjectStyles_();
  const el = document.getElementById('tabContent');
  el.innerHTML = '<p class="muted">Date-wise Query & Complaint Desk load ho raha hai...</p>';

  if (STATE.user && STATE.user.role === 'ADMIN' && typeof ensureTagDirectory === 'function') {
    await ensureTagDirectory();
  }

  const res = await apiCall({
    action: 'getComplaints',
    mobile: STATE.user.mobile,
    role: STATE.user.role,
    date: CMP_STATE.selectedDate || ''
  });

  if (!res.ok) {
    el.innerHTML = `<p class="msg-err">${cmpEsc_(res.error || 'Error loading complaints')}</p>`;
    return;
  }

  CMP_STATE.cache = res;
  if (!CMP_STATE.selectedDate) CMP_STATE.selectedDate = res.todayIst;
  renderComplaintsDesk_();
}

function cmpSelectDate(dateIso) {
  if (!dateIso || !CMP_STATE.cache) return;
  CMP_STATE.selectedDate = dateIso;
  CMP_STATE.viewMode = 'day';
  CMP_STATE.statusFilter = 'ALL';
  CMP_STATE.daySubTab = dateIso > CMP_STATE.cache.todayIst ? 'followup' : 'logged';
  renderComplaintsDesk_();
}

function cmpShiftSelectedDate(delta) {
  if (!CMP_STATE.cache) return;
  cmpSelectDate(cmpShiftDateStr_(CMP_STATE.selectedDate, delta));
}

function cmpSetViewMode(mode) { CMP_STATE.viewMode = mode; renderComplaintsDesk_(); }
function cmpSetSubTab(st) { CMP_STATE.daySubTab = st; CMP_STATE.statusFilter = 'ALL'; renderComplaintsDesk_(); }
function cmpSetStatusFilter(sf) { CMP_STATE.statusFilter = sf; renderComplaintsDesk_(); }
function cmpSetStaffFilter(mob) { CMP_STATE.staffFilter = mob; renderComplaintsDesk_(); }
function cmpSearchChange(val) { CMP_STATE.searchQuery = val; renderComplaintsDeskBody_(); }
function cmpToggleNewForm() { document.getElementById('cmpNewFormBox')?.classList.toggle('hidden'); }

function cmpOpenNewTagPicker() {
  openTagPicker({
    title: 'Tag Team Members for New Query',
    existingMobiles: CMP_STATE.newTaggedMobs,
    onSave: mobs => {
      CMP_STATE.newTaggedMobs = mobs;
      const lbl = document.getElementById('cmpNewTagLbl');
      if (lbl) lbl.textContent = mobs.length ? `${mobs.length} Tagged` : 'Tag Members';
    }
  });
}

async function cmpSubmitNewComplaint() {
  const topic = (document.getElementById('cmpNewTopic')?.value || '').trim();
  const summary = (document.getElementById('cmpNewSummary')?.value || '').trim();
  const status = document.getElementById('cmpNewStatus')?.value || 'YELLOW';
  const followUpDate = document.getElementById('cmpNewFollowUp')?.value || '';
  if (!topic && !summary) return showToast('Hospital / Topic aur Issue likhein');

  const btn = document.getElementById('cmpNewSubmitBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Saving...'; }

  const res = await apiCall({
    action: 'createComplaint',
    mobile: STATE.user.mobile,
    userName: STATE.user.name,
    role: STATE.user.role,
    topic, summary, status, followUpDate,
    taggedMobiles: CMP_STATE.newTaggedMobs.join(',')
  });

  if (btn) { btn.disabled = false; btn.textContent = '✅ Save Query'; }
  if (!res.ok) return showToast(res.error || 'Error creating query');

  CMP_STATE.newTaggedMobs = [];
  CMP_STATE.selectedDate = CMP_STATE.cache ? CMP_STATE.cache.todayIst : '';
  CMP_STATE.viewMode = 'day';
  CMP_STATE.daySubTab = 'logged';
  showToast(`Saved ${res.code}!`);
  loadComplaintsTab();
}

function renderComplaintsDesk_() {
  const el = document.getElementById('tabContent');
  const c = CMP_STATE.cache;
  if (!c) return;

  const isAdmin = c.isAdmin;
  const scoped = cmpScopedItems_();
  const yStats = cmpCalcStats_(scoped, c.yesterdayIst, c.todayIst);
  const tStats = cmpCalcStats_(scoped, c.todayIst, c.todayIst);
  const tmStats = cmpCalcStats_(scoped, c.tomorrowIst, c.todayIst);
  const selStats = cmpCalcStats_(scoped, CMP_STATE.selectedDate, c.todayIst);

  const staffOptions = (c.staffList || []).map(s =>
    `<option value="${cmpEsc_(s.mobile)}" ${CMP_STATE.staffFilter === s.mobile ? 'selected' : ''}>${cmpEsc_(s.name)} (${cmpEsc_(s.mobile)})</option>`
  ).join('');

  el.innerHTML = `
    <div class="cmp-strip">
      <button type="button" class="cmp-day-pill ${CMP_STATE.viewMode === 'day' && CMP_STATE.selectedDate === c.yesterdayIst ? 'active' : ''}" onclick="cmpSelectDate('${c.yesterdayIst}')">
        <span class="p-title">◀ Kal (Yesterday) · ${cmpFmtShort_(c.yesterdayIst)}</span>
        <span class="p-sub"><span>New: <b>${yStats.received}</b></span><span>🟢 ${yStats.solved}</span><span>Open: <b>${yStats.cumOpenTotal}</b></span></span>
      </button>

      <button type="button" class="cmp-day-pill ${CMP_STATE.viewMode === 'day' && CMP_STATE.selectedDate === c.todayIst ? 'active' : ''}" onclick="cmpSelectDate('${c.todayIst}')">
        <span class="p-title">📍 Aaj (Today) · ${cmpFmtShort_(c.todayIst)}</span>
        <span class="p-sub"><span>New: <b>${tStats.received}</b></span><span>🟢 ${tStats.solved}</span><span>Open: <b>${tStats.cumOpenTotal}</b></span></span>
      </button>

      <button type="button" class="cmp-day-pill ${CMP_STATE.viewMode === 'day' && CMP_STATE.selectedDate === c.tomorrowIst ? 'active' : ''}" onclick="cmpSelectDate('${c.tomorrowIst}')">
        <span class="p-title">▶ Kal (Tomorrow) · ${cmpFmtShort_(c.tomorrowIst)}</span>
        <span class="p-sub"><span>FU: <b>${tmStats.followUp}</b></span><span>Open: <b>${tmStats.cumOpenTotal}</b></span></span>
      </button>

      <div class="cmp-day-nav">
        <button type="button" class="btn-sm" onclick="cmpShiftSelectedDate(-1)">◀</button>
        <input type="date" id="cmpDatePicker" value="${CMP_STATE.selectedDate}" onchange="cmpSelectDate(this.value)" />
        <button type="button" class="btn-sm" onclick="cmpShiftSelectedDate(1)">▶</button>
        <button type="button" class="btn-sm" style="${CMP_STATE.viewMode === 'daywise' ? 'background:#0f172a;color:#fff;' : ''}" onclick="cmpSetViewMode('daywise')">📅 Day-Wise Log</button>
        <button type="button" class="btn-sm" style="${CMP_STATE.viewMode === 'all' ? 'background:#0f172a;color:#fff;' : ''}" onclick="cmpSetViewMode('all')">📋 All (${scoped.length})</button>
      </div>
    </div>

    <div class="cmp-kpi-row">
      <div class="cmp-kpi blu" onclick="CMP_STATE.viewMode='day'; cmpSetSubTab('logged')">
        <div class="k-lbl">📥 New (${cmpFmtShort_(CMP_STATE.selectedDate)})</div>
        <div class="k-val">${selStats.received}</div>
        <div class="k-note">RED ${selStats.redOnDate} · YEL ${selStats.yellowOnDate}</div>
      </div>
      <div class="cmp-kpi grn" onclick="CMP_STATE.viewMode='day'; cmpSetSubTab('solved')">
        <div class="k-lbl">✅ Solved (GREEN)</div>
        <div class="k-val">${selStats.solved}</div>
        <div class="k-note">Closed on this date</div>
      </div>
      <div class="cmp-kpi red" onclick="CMP_STATE.viewMode='day'; CMP_STATE.statusFilter='RED'; renderComplaintsDeskBody_()">
        <div class="k-lbl">🔴 Open RED (As of Date)</div>
        <div class="k-val">${selStats.cumOpenRed}</div>
        <div class="k-note">Cumulative unclosed RED</div>
      </div>
      <div class="cmp-kpi yel" onclick="CMP_STATE.viewMode='day'; CMP_STATE.statusFilter='YELLOW'; renderComplaintsDeskBody_()">
        <div class="k-lbl">🟡 Open YELLOW (As of Date)</div>
        <div class="k-val">${selStats.cumOpenYellow}</div>
        <div class="k-note">Cumulative unclosed YEL</div>
      </div>
      <div class="cmp-kpi amb" onclick="document.getElementById('cmpBacklogSec')?.scrollIntoView({behavior:'smooth'})">
        <div class="k-lbl">⏳ Total Pending / Backlog</div>
        <div class="k-val">${selStats.cumOpenTotal}</div>
        <div class="k-note">Prior backlog: ${selStats.backlogTotal} · FU: ${selStats.followUp}</div>
      </div>
    </div>

    <div class="cmp-sel-bar">
      <div class="cmp-sel-left">
        <button type="button" class="btn-sm" onclick="cmpSelectAllPendingCurrent()">☑ Select All Pending</button>
        <button type="button" class="btn-sm" onclick="cmpClearSelection()">Clear</button>
        <span class="cmp-badge cmp-b-FU" id="cmpSelCountLbl">${CMP_STATE.selectedKeys.length} Selected</span>
      </div>
      <div class="cmp-sel-right">
        <button type="button" class="btn-primary" style="width:auto; padding:7px 14px; font-size:12px;" onclick="cmpOpenLandscapePdfModal()">🖨️ Export Selected to Landscape PDF</button>
      </div>
    </div>

    <div class="filter-bar" style="justify-content:space-between; align-items:center;">
      <div style="display:flex; gap:6px; flex-wrap:wrap; flex:1; align-items:center;">
        <input id="cmpSearchInput" placeholder="Search #Code, hospital, issue, staff..." value="${cmpEsc_(CMP_STATE.searchQuery)}" oninput="cmpSearchChange(this.value)" style="min-width:190px; flex:1; max-width:300px;" />
        <select onchange="cmpSetStatusFilter(this.value)">
          <option value="ALL" ${CMP_STATE.statusFilter === 'ALL' ? 'selected' : ''}>All Status</option>
          <option value="RED" ${CMP_STATE.statusFilter === 'RED' ? 'selected' : ''}>🔴 RED Only</option>
          <option value="YELLOW" ${CMP_STATE.statusFilter === 'YELLOW' ? 'selected' : ''}>🟡 YELLOW Only</option>
          <option value="GREEN" ${CMP_STATE.statusFilter === 'GREEN' ? 'selected' : ''}>🟢 GREEN Only</option>
        </select>
        ${isAdmin ? `
          <select onchange="cmpSetStaffFilter(this.value)">
            <option value="">All Staff (Full Desk)</option>
            ${staffOptions}
          </select>
        ` : `<span class="cmp-badge cmp-b-FU">My Queries &amp; Tagged Only</span>`}
      </div>
      <div style="display:flex; gap:6px;">
        <button type="button" class="btn-sm" onclick="loadComplaintsTab()">↻ Sync</button>
        <button type="button" class="btn-primary" style="width:auto; padding:8px 14px;" onclick="cmpToggleNewForm()">+ New Complaint</button>
      </div>
    </div>

    <div id="cmpNewFormBox" class="cmp-new-box hidden">
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <strong>📝 Raise New Query / Complaint (Date Auto-Saved in IST)</strong>
        <button type="button" class="btn-sm" onclick="cmpToggleNewForm()">✕</button>
      </div>
      <div class="cmp-new-grid">
        <input id="cmpNewTopic" placeholder="Hospital / Client / Topic" />
        <select id="cmpNewStatus">
          <option value="YELLOW">🟡 YELLOW (Normal / In Progress)</option>
          <option value="RED">🔴 RED (Urgent / Escalated)</option>
        </select>
        <div>
          <input id="cmpNewFollowUp" type="date" />
          <small class="muted">Follow-Up Date (Optional)</small>
        </div>
        <button type="button" class="btn-sm" style="background:#eff6ff; border-color:#bfdbfe; color:#1d4ed8; font-weight:700;" onclick="cmpOpenNewTagPicker()">
          🏷️ <span id="cmpNewTagLbl">Tag Members</span>
        </button>
      </div>
      <textarea id="cmpNewSummary" rows="2" placeholder="Issue summary / details..." style="width:100%; box-sizing:border-box; margin-top:8px; padding:8px; border:1px solid #cbd5e1; border-radius:7px;"></textarea>
      <div style="margin-top:8px; display:flex; gap:8px;">
        <button type="button" id="cmpNewSubmitBtn" class="btn-primary" style="width:auto; padding:8px 16px;" onclick="cmpSubmitNewComplaint()">✅ Save Query</button>
        <button type="button" class="btn-sm" onclick="cmpToggleNewForm()">Cancel</button>
      </div>
    </div>

    <div id="cmpDeskBody"></div>
  `;
  renderComplaintsDeskBody_();
}

function cmpRenderRowsBlock_(rows, showAgeBadge) {
  if (!rows.length) return '<p class="muted" style="padding:10px 4px;">Is view mein koi complaint nahi hai.</p>';

  const desktopRows = rows.map(it => {
    const checked = cmpIsSelected_(it) ? 'checked' : '';
    const latest = it.latestUpdate ? cmpLinkify_(it.latestUpdate.text) : '<span class="muted">No updates yet</span>';
    const latestCls = it.status === 'GREEN' ? 'grn' : (it.status === 'YELLOW' ? 'yel' : '');
    const olderChips = (it.olderUpdates || []).length
      ? `<div class="cmp-older-rail">` + it.olderUpdates.map(u => `<div class="cmp-older-chip"><small>${cmpEsc_(u.col || 'Older')}</small>${cmpLinkify_(u.text)}</div>`).join('') + `</div>`
      : '<span class="muted">—</span>';

    return `
      <tr>
        <td style="text-align:center;"><input type="checkbox" ${checked} onchange="cmpToggleSelect(${it.rowIndex}, '${cmpEsc_(it.code)}')" /></td>
        <td style="white-space:nowrap; font-size:11px;">
          <b>${cmpEsc_(it.createdDisplay)}</b>
          ${it.lastUpdatedDisplay && it.lastUpdatedDisplay !== it.createdDisplay ? `<div class="muted">Upd: ${cmpEsc_(it.lastUpdatedDisplay)}</div>` : ''}
          ${it.followUpDisplay && it.status !== 'GREEN' ? `<div><span class="cmp-badge cmp-b-FU">FU: ${cmpEsc_(it.followUpDisplay)}</span></div>` : ''}
          ${it.status === 'GREEN' && it.closedDisplay ? `<div style="color:#166534;">Cls: ${cmpEsc_(it.closedDisplay)}</div>` : ''}
        </td>
        <td style="white-space:nowrap;">
          <span class="cmp-badge cmp-b-${it.status}">${it.status}</span>
          ${showAgeBadge && it.pendingDays > 0 ? `<span class="cmp-badge cmp-b-AGE">${it.pendingDays}d old</span>` : ''}
        </td>
        <td>
          <b>${cmpEsc_(it.code)} · ${cmpEsc_(it.topic || '—')}</b>
          <div style="font-size:12px; color:#334155; max-width:230px; white-space:normal;">${cmpLinkify_(it.summary || '')}</div>
          <div style="font-size:11px; color:#64748b;">By: <b>${cmpEsc_(it.createdByName)}</b></div>
          ${it.taggedMobiles.length ? `<div style="font-size:11px; color:#1d4ed8;">Tagged: ${cmpFormatTaggedNames_(it.taggedMobiles)}</div>` : ''}
        </td>
        <td>
          <div class="cmp-latest-box ${latestCls}">
            <div class="cmp-latest-lbl">Latest Update</div>
            ${latest}
          </div>
        </td>
        <td>${olderChips}</td>
        <td style="white-space:nowrap;">
          <div style="display:flex; flex-direction:column; gap:4px;">
            <button type="button" class="btn-sm" onclick="cmpOpenUpdateModal(${it.rowIndex})">💬 Update / FU</button>
            <button type="button" class="btn-sm" onclick="cmpOpenRowTagPicker(${it.rowIndex})">🏷️ Tag</button>
            ${it.status !== 'GREEN' ? `<button type="button" class="btn-sm" style="background:#dcfce7; color:#166534; border-color:#86efac;" onclick="cmpQuickClose(${it.rowIndex})">✅ Close</button>` : ''}
          </div>
        </td>
      </tr>
    `;
  }).join('');

  const mobileCards = rows.map(it => {
    const checked = cmpIsSelected_(it) ? 'checked' : '';
    const latest = it.latestUpdate ? cmpLinkify_(it.latestUpdate.text) : 'No updates yet';
    const olderChips = (it.olderUpdates || []).length
      ? `<div class="cmp-older-rail" style="max-width:100%; margin-top:6px;">` + it.olderUpdates.map(u => `<div class="cmp-older-chip"><small>${cmpEsc_(u.col || 'Older')}</small>${cmpLinkify_(u.text)}</div>`).join('') + `</div>`
      : '';

    return `
      <div class="m-card">
        <div class="m-card-top">
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <input type="checkbox" ${checked} onchange="cmpToggleSelect(${it.rowIndex}, '${cmpEsc_(it.code)}')" />
            <b>${cmpEsc_(it.code)}</b>
            <span class="cmp-badge cmp-b-${it.status}">${it.status}</span>
            ${showAgeBadge && it.pendingDays > 0 ? `<span class="cmp-badge cmp-b-AGE">${it.pendingDays}d old</span>` : ''}
          </div>
          <small class="muted">${cmpEsc_(it.createdDisplay)}</small>
        </div>
        <div class="m-card-title">${cmpEsc_(it.topic || '—')}</div>
        <div class="m-card-sub">${cmpLinkify_(it.summary || '')}</div>
        <div class="cmp-latest-box" style="max-width:100%; margin-top:6px;">
          <div class="cmp-latest-lbl">Latest Update</div>
          ${latest}
        </div>
        ${olderChips}
        <div class="m-card-actions">
          <button type="button" class="btn-sm" onclick="cmpOpenUpdateModal(${it.rowIndex})">💬 Update / FU</button>
          <button type="button" class="btn-sm" onclick="cmpOpenRowTagPicker(${it.rowIndex})">🏷️ Tag</button>
          ${it.status !== 'GREEN' ? `<button type="button" class="btn-sm" style="background:#dcfce7; color:#166534; border-color:#86efac;" onclick="cmpQuickClose(${it.rowIndex})">✅ Close</button>` : ''}
        </div>
      </div>
    `;
  }).join('');

  return `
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
        <tbody>${desktopRows}</tbody>
      </table>
    </div>
    <div class="mobile-cards">${mobileCards}</div>
  `;
}

function renderComplaintsDeskBody_() {
  const body = document.getElementById('cmpDeskBody');
  const c = CMP_STATE.cache;
  if (!body || !c) return;

  const scoped = cmpScopedItems_();
  const statusMatch = it => CMP_STATE.statusFilter === 'ALL' || it.status === CMP_STATE.statusFilter;

  if (CMP_STATE.viewMode === 'daywise') {
    const map = {};
    const touch = iso => {
      if (!iso) return null;
      if (!map[iso]) map[iso] = { date: iso, received: 0, solved: 0, red: 0, yellow: 0, updated: 0, followUp: 0 };
      return map[iso];
    };
    scoped.forEach(it => {
      if (it.createdDate) {
        const d = touch(it.createdDate);
        d.received++;
        if (it.status === 'RED') d.red++;
        else if (it.status === 'YELLOW') d.yellow++;
      }
      if (it.status === 'GREEN' && it.effectiveClosedDate) touch(it.effectiveClosedDate).solved++;
      if (it.lastUpdatedDate && it.lastUpdatedDate !== it.createdDate) touch(it.lastUpdatedDate).updated++;
      if (it.followUpDate && it.status !== 'GREEN') touch(it.followUpDate).followUp++;
    });
    const days = Object.values(map).sort((a, b) => b.date.localeCompare(a.date));
    body.innerHTML = `
      <div class="cmp-sec-head"><span>📅 Date-Wise Summary</span><small class="muted">${days.length} days</small></div>
      <div class="excel-wrap">
        <table class="excel-table">
          <thead><tr><th>Date (IST)</th><th>New</th><th>Solved</th><th>Open RED</th><th>Open YEL</th><th>Updates</th><th>FU Due</th><th>Action</th></tr></thead>
          <tbody>
            ${days.map(d => {
              const st = cmpCalcStats_(scoped, d.date, c.todayIst);
              return `<tr>
                <td><b>${cmpFmtFull_(d.date)}</b></td>
                <td><b>${d.received}</b></td>
                <td style="color:#166534;font-weight:700;">${d.solved}</td>
                <td style="color:#991b1b;font-weight:700;">${st.cumOpenRed}</td>
                <td style="color:#92400e;font-weight:700;">${st.cumOpenYellow}</td>
                <td>${d.updated}</td>
                <td>${d.followUp}</td>
                <td><button type="button" class="btn-sm" onclick="cmpSelectDate('${d.date}')">Open →</button></td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
    return;
  }

  if (CMP_STATE.viewMode === 'all') {
    const filtered = scoped.filter(statusMatch);
    body.innerHTML = `<div class="cmp-sec-head"><span>📋 Sabhi Complaints</span><span>${filtered.length}</span></div>` + cmpRenderRowsBlock_(filtered, true);
    return;
  }

  const d = CMP_STATE.selectedDate;
  const st = cmpCalcStats_(scoped, d, c.todayIst);
  const loggedList = scoped.filter(it => it.createdDate === d && statusMatch(it));
  const solvedList = scoped.filter(it => it.status === 'GREEN' && it.effectiveClosedDate === d && statusMatch(it));
  const updatedList = scoped.filter(it => it.lastUpdatedDate === d && it.createdDate !== d && statusMatch(it));
  const fuList = scoped.filter(it => it.followUpDate === d && it.status !== 'GREEN' && statusMatch(it));

  let activeList = loggedList;
  let activeLabel = `📥 Is Din Aayi Complaints (${cmpFmtFull_(d)})`;
  if (CMP_STATE.daySubTab === 'solved') { activeList = solvedList; activeLabel = `✅ Is Din Solve Hui (${cmpFmtFull_(d)})`; }
  else if (CMP_STATE.daySubTab === 'updated') { activeList = updatedList; activeLabel = `🔄 Is Din Update Hui (${cmpFmtFull_(d)})`; }
  else if (CMP_STATE.daySubTab === 'followup') { activeList = fuList; activeLabel = `📅 Follow-Up Due (${cmpFmtFull_(d)})`; }

  const refDate = d <= c.todayIst ? d : c.todayIst;
  const backlogList = scoped
    .filter(it => it.status !== 'GREEN' && it.createdDate && it.createdDate < refDate && statusMatch(it))
    .sort((a, b) => (a.status !== b.status ? (a.status === 'RED' ? -1 : 1) : (a.createdDate || '').localeCompare(b.createdDate || '')));

  body.innerHTML = `
    <div class="cmp-subtabs">
      <button type="button" class="cmp-stab ${CMP_STATE.daySubTab === 'logged' ? 'active' : ''}" onclick="cmpSetSubTab('logged')">📥 New (${st.received})</button>
      <button type="button" class="cmp-stab ${CMP_STATE.daySubTab === 'solved' ? 'active' : ''}" onclick="cmpSetSubTab('solved')">✅ Solved (${st.solved})</button>
      <button type="button" class="cmp-stab ${CMP_STATE.daySubTab === 'updated' ? 'active' : ''}" onclick="cmpSetSubTab('updated')">🔄 Updated (${st.updated})</button>
      <button type="button" class="cmp-stab ${CMP_STATE.daySubTab === 'followup' ? 'active' : ''}" onclick="cmpSetSubTab('followup')">📅 Follow-Up (${st.followUp})</button>
    </div>
    <div class="cmp-sec-head"><span>${activeLabel}</span><span>${activeList.length} shown</span></div>
    ${cmpRenderRowsBlock_(activeList, false)}
    <div id="cmpBacklogSec" class="cmp-sec-head backlog">
      <span>⏳ Carry-Over Open Backlog (Pending before ${cmpFmtShort_(refDate)})</span>
      <span>${backlogList.length} pending</span>
    </div>
    ${cmpRenderRowsBlock_(backlogList, true)}
  `;
}

function cmpOpenLandscapePdfModal() {
  const allItems = (CMP_STATE.cache && CMP_STATE.cache.items) || [];
  const selectedItems = allItems.filter(it => cmpIsSelected_(it));
  if (!selectedItems.length) return showToast('Pehle kam se kam 1 complaint select karein');

  document.getElementById('cmpPrintOverlay')?.remove();
  const redCount = selectedItems.filter(i => i.status === 'RED').length;
  const yelCount = selectedItems.filter(i => i.status === 'YELLOW').length;

  const rowsHtml = selectedItems.map(it => {
    const updList = (it.updates || []).slice(0, CMP_STATE.pdfIncludeAllUpdates ? 99 : 3);
    const updHtml = updList.map((u, idx) =>
      idx === 0
        ? `<div style="font-weight:700; color:#0f172a; margin-bottom:4px;">LATEST: ${cmpEsc_(u.text)}</div>`
        : `<div style="font-size:10.5px; color:#334155; margin-bottom:2px;">• ${cmpEsc_(u.text)}</div>`
    ).join('') || '<span class="muted">No updates</span>';

    return `
      <tr>
        <td style="white-space:nowrap;"><b>${cmpEsc_(it.code)}</b><br><span class="cmp-badge cmp-b-${it.status}">${it.status}</span>${it.pendingDays ? `<br><small>${it.pendingDays}d old</small>` : ''}</td>
        <td style="white-space:nowrap; font-size:11px;">
          <div><b>Logged:</b> ${cmpEsc_(it.createdDisplay)}</div>
          ${it.lastUpdatedDisplay ? `<div><b>Last:</b> ${cmpEsc_(it.lastUpdatedDisplay)}</div>` : ''}
          ${it.followUpDisplay ? `<div><b>FU:</b> ${cmpEsc_(it.followUpDisplay)}</div>` : ''}
        </td>
        <td><b>${cmpEsc_(it.topic || '—')}</b><div style="font-size:11px; margin-top:2px;">${cmpEsc_(it.summary || '')}</div><div style="font-size:10.5px; color:#64748b;">By: ${cmpEsc_(it.createdByName)}</div></td>
        <td>${updHtml}</td>
        <td style="width:28%;">
          <div class="cmp-hand-lines">
            <div class="cmp-hand-line"></div>
            <div class="cmp-hand-line"></div>
            <div class="cmp-hand-line"></div>
          </div>
          <div class="cmp-hand-meta">
            <span>Action Taken: __________</span>
            <span>Next Date: ______</span>
            <span>Sign: ______</span>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  const overlay = document.createElement('div');
  overlay.id = 'cmpPrintOverlay';
  overlay.className = 'cmp-print-overlay';
  overlay.innerHTML = `
    <div class="cmp-print-toolbar">
      <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
        <strong>🖨️ A4 Landscape PDF Preview (${selectedItems.length})</strong>
        <label style="color:#fff; font-size:12px; display:flex; align-items:center; gap:4px; margin:0;">
          <input type="checkbox" id="cmpPdfAllUpdChk" ${CMP_STATE.pdfIncludeAllUpdates ? 'checked' : ''} onchange="CMP_STATE.pdfIncludeAllUpdates=this.checked; cmpOpenLandscapePdfModal();" />
          Full Update Trail
        </label>
      </div>
      <div style="display:flex; gap:8px;">
        <button type="button" class="btn-primary" style="width:auto; padding:7px 14px;" onclick="window.print()">Print / Save PDF</button>
        <button type="button" class="btn-sm" onclick="document.getElementById('cmpPrintOverlay')?.remove()">✕ Close</button>
      </div>
    </div>
    <div class="cmp-print-sheet">
      <div class="cmp-pdf-hdr">
        <div>
          <div class="cmp-pdf-brand">☂ Umbrella Healthcare Consultancy</div>
          <div class="cmp-pdf-tag">Always and Anywhere With You</div>
        </div>
        <div class="cmp-pdf-meta">
          <b>PENDING COMPLAINTS &amp; ACTION FOLLOW-UP SHEET</b><br>
          Reference Date: ${cmpEsc_(cmpFmtFull_(CMP_STATE.selectedDate))} · IST
        </div>
      </div>
      <div class="cmp-pdf-summary">
        Selected: ${selectedItems.length} &nbsp;|&nbsp; RED: ${redCount} &nbsp;|&nbsp; YELLOW: ${yelCount} &nbsp;|&nbsp; Note: ${cmpEsc_(CMP_STATE.pdfInstruction)}
      </div>
      <table class="cmp-pdf-table">
        <thead>
          <tr>
            <th>Code &amp; Priority</th>
            <th>Dates (IST)</th>
            <th>Hospital / Issue Summary</th>
            <th>Full Update Trail (Latest → Older)</th>
            <th>Handwritten Action / Update (Next Date &amp; Sign)</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <div class="cmp-pdf-ftr">
        <span>Page 1</span>
        <span>Prepared By (Admin): ______________________</span>
        <span>Received By / Signature &amp; Date: ______________________</span>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
}

function cmpFindByRow_(rowIndex) {
  return ((CMP_STATE.cache && CMP_STATE.cache.items) || []).find(it => it.rowIndex === Number(rowIndex));
}

function cmpOpenRowTagPicker(rowIndex) {
  const it = cmpFindByRow_(rowIndex);
  if (!it) return;
  openTagPicker({
    title: `Tag Team Members — ${it.code}`,
    existingMobiles: it.taggedMobiles || [],
    onSave: async mobs => {
      const res = await apiCall({
        action: 'tagComplaintUsers', rowIndex: it.rowIndex, code: it.code, createdAtRaw: it.createdAtRaw,
        mobile: STATE.user.mobile, role: STATE.user.role, taggedMobiles: mobs.join(',')
      });
      if (res.ok) { showToast('Tags updated!'); loadComplaintsTab(); }
      else showToast(res.error || 'Tag update failed');
    }
  });
}

async function cmpQuickClose(rowIndex) {
  const it = cmpFindByRow_(rowIndex);
  if (!it) return;
  const reason = prompt(`${it.code} ko GREEN (Close) karne ka reason:`, 'Resolved / Closed');
  if (reason === null) return;
  const res = await apiCall({
    action: 'closeComplaint', rowIndex: it.rowIndex, code: it.code, createdAtRaw: it.createdAtRaw,
    reason: reason.trim() || 'Closed', mobile: STATE.user.mobile, userName: STATE.user.name, role: STATE.user.role
  });
  if (res.ok) { showToast(`${it.code} marked GREEN!`); loadComplaintsTab(); }
  else showToast(res.error || 'Close failed');
}

function cmpCloseModal() {
  document.getElementById('cmpUpdateModal')?.remove();
  CMP_STATE.activeModalRow = null;
}

function cmpOpenUpdateModal(rowIndex) {
  const it = cmpFindByRow_(rowIndex);
  if (!it) return;
  CMP_STATE.activeModalRow = it;
  cmpCloseModal();

  const overlay = document.createElement('div');
  overlay.id = 'cmpUpdateModal';
  overlay.className = 'cmp-modal-bg';
  overlay.innerHTML = `
    <div class="cmp-modal">
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <strong>💬 Update ${cmpEsc_(it.code)} — ${cmpEsc_(it.topic)}</strong>
        <button type="button" class="btn-sm" onclick="cmpCloseModal()">✕</button>
      </div>
      <div style="font-size:11px; color:#64748b; margin-top:4px;">Logged: <b>${cmpEsc_(it.createdDisplay)}</b> · Status: <span class="cmp-badge cmp-b-${it.status}">${it.status}</span></div>
      <label>Update Message</label>
      <textarea id="cmpUpdMsg" rows="3" placeholder="Kya action liya gaya..."></textarea>
      <label>Status Update (Optional)</label>
      <select id="cmpUpdStatus">
        <option value="">Same rakhein (${it.status})</option>
        <option value="RED">🔴 RED</option>
        <option value="YELLOW">🟡 YELLOW</option>
        <option value="GREEN">🟢 GREEN (Close)</option>
      </select>
      <label>Follow-Up Date</label>
      <input id="cmpUpdFuDate" type="date" value="${cmpEsc_(it.followUpDate || '')}" />
      <label>Follow-Up Time / Note (Optional)</label>
      <input id="cmpUpdNextNote" placeholder="e.g. 10:30 AM call back" />
      <div style="display:flex; gap:8px; margin-top:12px;">
        <button type="button" id="cmpUpdSaveBtn" class="btn-primary" style="flex:1;" onclick="cmpSubmitUpdate()">✅ Save Update</button>
        <button type="button" class="btn-sm" onclick="cmpCloseModal()">Cancel</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  CMP_STATE.activeModalRow = it;
  setTimeout(() => document.getElementById('cmpUpdMsg')?.focus(), 60);
}

async function cmpSubmitUpdate() {
  const it = CMP_STATE.activeModalRow;
  if (!it) return;
  const message = (document.getElementById('cmpUpdMsg')?.value || '').trim();
  const nextStatus = document.getElementById('cmpUpdStatus')?.value || '';
  const followUpDate = document.getElementById('cmpUpdFuDate')?.value || '';
  const nextNote = (document.getElementById('cmpUpdNextNote')?.value || '').trim();
  if (!message && !nextStatus && !followUpDate) return showToast('Message, Status ya Follow-Up date bharein');

  const btn = document.getElementById('cmpUpdSaveBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Saving...'; }

  const res = await apiCall({
    action: 'addComplaintUpdate', rowIndex: it.rowIndex, code: it.code, createdAtRaw: it.createdAtRaw,
    mobile: STATE.user.mobile, userName: STATE.user.name, role: STATE.user.role,
    message, nextStatus, followUpDate: followUpDate || (it.followUpDate ? 'CLEAR' : ''), nextNote
  });

  if (btn) { btn.disabled = false; btn.textContent = '✅ Save Update'; }
  if (!res.ok) return showToast(res.error || 'Update failed');
  cmpCloseModal();
  showToast('Update saved!');
  loadComplaintsTab();
}
