let ROSTER_MONTH = (() => {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
})();
let ROSTER_TAGGED_MOBS = [];
let ROSTER_CACHE = null;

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

function shiftRosterMonth(delta) {
  const [y, m] = ROSTER_MONTH.split('-').map(Number);
  const dt = new Date(y, (m - 1) + delta, 1);
  ROSTER_MONTH = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0');
  loadRosterTab();
}

function resetRosterToday() {
  const d = new Date();
  ROSTER_MONTH = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  loadRosterTab();
}

function openRosterTagPicker() {
  openTagPicker({
    title: 'Select Associates for Calendar Roster',
    existingMobiles: ROSTER_TAGGED_MOBS,
    onSave: mobs => {
      ROSTER_TAGGED_MOBS = mobs;
      renderRosterSelectedPreview();
    }
  });
}

function renderRosterSelectedPreview() {
  const span = document.getElementById('rTagPreview');
  if (!span) return;
  if (!ROSTER_TAGGED_MOBS.length) {
    span.textContent = 'Koi select nahi (Tap to Tag)';
    return;
  }
  const dir = STATE.tagDirectory || [];
  span.textContent = ROSTER_TAGGED_MOBS.map(m => {
    const u = dir.find(x => x.mobile === m);
    return u ? `${u.name}` : m;
  }).join(', ');
}

async function loadRosterTab() {
  const el = document.getElementById('tabContent');
  el.innerHTML = '<p class="muted">WORKING TARGETS Monthly Calendar load ho raha hai...</p>';
  const isAdmin = STATE.user.role === 'ADMIN';
  if (isAdmin) await ensureTagDirectory();

  const res = await apiCall({
    action: 'getRoster',
    mobile: STATE.user.mobile,
    role: STATE.user.role,
    sheetColumn: STATE.user.sheetColumn,
    month: ROSTER_MONTH
  });
  if (!res.ok) { el.innerHTML = `<p class="msg-err">${res.error}</p>`; return; }
  ROSTER_CACHE = res;

  const [yr, mo] = ROSTER_MONTH.split('-').map(Number);
  const monthTitle = new Date(yr, mo - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const associates = res.associates || [];
  const todayIso = new Date().toISOString().slice(0, 10);

  el.innerHTML = `
    <!-- Calendar Header Controls -->
    <div class="filter-bar" style="justify-content:space-between; align-items:center;">
      <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
        <button type="button" class="btn-sm" onclick="shiftRosterMonth(-1)">◀ Prev</button>
        <strong style="font-size:15px; min-width:135px; text-align:center;">🗓️ ${monthTitle}</strong>
        <button type="button" class="btn-sm" onclick="shiftRosterMonth(1)">Next ▶</button>
        <button type="button" class="btn-sm" onclick="resetRosterToday()">Today</button>
      </div>

      <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
        ${isAdmin ? `<select id="calAssocFilter" onchange="renderMonthlyCalendar()"><option value="">All Team Columns</option>${associates.map(a => `<option value="${a}">${a}</option>`).join('')}</select>` : ''}
        <a href="${res.sheetUrl}" target="_blank" rel="noopener noreferrer" class="btn-sm" style="background:#fef2f2; color:#b91c1c; border-color:#fecaca; font-weight:700;">
          📊 Open Full Calendar Sheet ↗
        </a>
      </div>
    </div>

    <!-- Quick Add / Assign Visit to WORKING TARGETS Calendar -->
    <div class="filter-bar">
      <input id="rDate" type="date" value="${todayIso}" />
      <input id="rLoc" placeholder="Hospital / City" />
      <input id="rPurp" placeholder="Visit Purpose / Target" style="flex:1; min-width:160px;" />
      <input id="rTime" placeholder="Time (e.g. 10:30 AM)" style="max-width:150px;" />
      ${isAdmin ? `
        <button type="button" class="btn-sm" style="background:#eff6ff; border-color:#bfdbfe; color:#1d4ed8; font-weight:700;" onclick="openRosterTagPicker()">
          🏷️ <span id="rTagPreview">Tag Associates</span>
        </button>
      ` : ''}
      <button type="button" class="btn-primary" style="width:auto; padding:8px 14px;" onclick="submitRoster()">+ Add to Calendar</button>
    </div>

    <!-- Lightweight Full Month Grid (Desktop) + Stacked Date Cards (Mobile) -->
    <div id="monthlyCalendarContainer"></div>
  `;

  renderRosterSelectedPreview();
  renderMonthlyCalendar();
}

function renderMonthlyCalendar() {
  const container = document.getElementById('monthlyCalendarContainer');
  if (!container || !ROSTER_CACHE) return;

  const filterTag = (document.getElementById('calAssocFilter')?.value || '').toUpperCase();
  const items = (ROSTER_CACHE.items || []).filter(ev => !filterTag || ev.associateTag === filterTag);

  const byDate = {};
  items.forEach(ev => {
    if (!byDate[ev.date]) byDate[ev.date] = [];
    byDate[ev.date].push(ev);
  });

  const [yr, mo] = ROSTER_MONTH.split('-').map(Number);
  const firstDayDow = new Date(yr, mo - 1, 1).getDay(); // 0=Sun
  const daysInMonth = new Date(yr, mo, 0).getDate();
  const todayIso = new Date().toISOString().slice(0, 10);
  const isAdmin = STATE.user.role === 'ADMIN';

  // Desktop 7-Column Lightweight Month Grid
  const dowNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  let gridHtml = `<div class="cal-month-grid">`;
  dowNames.forEach(d => { gridHtml += `<div class="cal-dow">${d}</div>`; });

  for (let b = 0; b < firstDayDow; b++) {
    gridHtml += `<div class="cal-cell empty"></div>`;
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const ymd = ROSTER_MONTH + '-' + String(day).padStart(2, '0');
    const dayEvents = byDate[ymd] || [];
    const isToday = ymd === todayIso;

    gridHtml += `
      <div class="cal-cell ${isToday ? 'today' : ''}">
        <div class="cal-cell-head">
          <span class="cal-day-num">${day}</span>
          <button type="button" class="cal-add-mini" title="Add on ${ymd}" onclick="quickPickCalendarDate('${ymd}')">+</button>
        </div>
        <div class="cal-events-list">
          ${dayEvents.map(ev => {
            const cls = ev.status === 'DONE' ? 'ev-done' : (ev.status === 'RESCHEDULED' ? 'ev-red' : 'ev-pend');
            return `
              <div class="cal-ev-pill ${cls}" onclick='openCalendarEventAction(${JSON.stringify(ev)})'>
                <b>${ev.associateTag}:</b> ${ev.text}
                ${ev.remark ? `<div style="font-size:10px; opacity:0.85;">↳ ${ev.remark}</div>` : ''}
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }
  gridHtml += `</div>`;

  // Mobile Stacked Date Cards (Only dates with events or today, super fast on phone!)
  let mobileHtml = `<div class="mobile-cards">`;
  const activeDates = Object.keys(byDate).sort();
  if (!activeDates.length) {
    mobileHtml += `<p class="muted">Is mahine (${ROSTER_MONTH}) mein koi calendar entry nahi hai. Upar se naya schedule add karein.</p>`;
  } else {
    activeDates.forEach(ymd => {
      const evs = byDate[ymd];
      mobileHtml += `
        <div class="m-card">
          <div class="m-card-top">
            <b>📅 ${evs[0].displayDate}</b>
            <button type="button" class="btn-sm" onclick="quickPickCalendarDate('${ymd}')">+ Add Here</button>
          </div>
          ${evs.map(ev => {
            const stCls = ev.status === 'DONE' ? 'st-GREEN' : (ev.status === 'RESCHEDULED' ? 'st-RED' : 'st-YELLOW');
            return `
              <div style="border-top:1px solid #f1f5f9; padding-top:6px; margin-top:6px;">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                  <b style="color:#b91c1c;">${ev.associateTag}</b>
                  <span class="${stCls}">${ev.status}</span>
                </div>
                <div class="m-card-sub" style="margin:3px 0;">${ev.text}</div>
                ${ev.remark ? `<small class="muted">Remark: ${ev.remark}</small>` : ''}
                ${isAdmin ? `
                  <div class="m-card-actions">
                    <button type="button" class="btn-sm" onclick='openCalendarEventAction(${JSON.stringify(ev)})'>Update / Tag</button>
                  </div>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
      `;
    });
  }
  mobileHtml += `</div>`;

  container.innerHTML = gridHtml + mobileHtml;
}

function quickPickCalendarDate(ymd) {
  const inp = document.getElementById('rDate');
  if (inp) {
    inp.value = ymd;
    inp.scrollIntoView({ behavior: 'smooth', block: 'center' });
    document.getElementById('rLoc')?.focus();
    showToast('Date selected: ' + ymd);
  }
}

function openCalendarEventAction(ev) {
  if (STATE.user.role !== 'ADMIN') {
    showToast(`${ev.associateTag}: ${ev.text}`);
    return;
  }
  const choice = prompt(
    `${ev.associateTag} (${ev.displayDate})\n${ev.text}\n\n1 = Mark DONE\n2 = Reschedule / Remark\n3 = Tag More Associates`,
    '1'
  );
  if (!choice) return;

  if (choice.trim() === '3') {
    openTagPicker({
      title: 'Tag More Associates (' + ev.displayDate + ')',
      existingMobiles: ev.taggedMobiles || [],
      onSave: async mobs => {
        const res = await apiCall({
          action: 'adminUpdateRoster',
          role: STATE.user.role,
          rowIndex: ev.rowIndex,
          colIndex: ev.colIndex,
          taggedMobiles: mobs.join(',')
        });
        if (res.ok) { showToast('Tagged & synced to sheet'); loadRosterTab(); }
      }
    });
    return;
  }

  const status = choice.trim() === '1' ? 'DONE' : 'RESCHEDULED';
  const remark = prompt('Remark (optional):') || '';
  apiCall({
    action: 'adminUpdateRoster',
    role: STATE.user.role,
    rowIndex: ev.rowIndex,
    colIndex: ev.colIndex,
    status,
    remark
  }).then(res => {
    if (res.ok) { showToast('Calendar updated'); loadRosterTab(); }
    else showToast(res.error || 'Error');
  });
}

async function submitRoster() {
  const date = document.getElementById('rDate').value;
  const location = document.getElementById('rLoc').value.trim();
  const purpose = document.getElementById('rPurp').value.trim();
  const timeSlot = document.getElementById('rTime').value.trim();
  if (!date || !location) return showToast('Date aur Hospital/City zaroori hai');

  const res = await apiCall({
    action: 'saveRosterEntry',
    mobile: STATE.user.mobile,
    role: STATE.user.role,
    userName: STATE.user.name,
    sheetColumn: STATE.user.sheetColumn,
    date,
    location,
    purpose,
    timeSlot,
    taggedMobiles: ROSTER_TAGGED_MOBS.join(',')
  });
  if (res.ok) {
    ROSTER_TAGGED_MOBS = [];
    showToast('Added to WORKING TARGETS Calendar!');
    loadRosterTab();
  } else {
    showToast(res.error || 'Error saving schedule');
  }
}
