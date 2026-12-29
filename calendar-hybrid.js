// =========================================================================
// UMBRELLA MASTER PORTAL — CALENDAR + COMPLAINT HYBRID FRONTEND (v1 FINAL)
// Rules:
//   - Point-wise separate tasks per date (never merged)
//   - Staff can create tasks on any date; sees ONLY own + Admin-tagged tasks/complaints
//   - Admin can create, tag any staff on tasks/complaints, open task popup to Approve/Tick, and Delete
//   - Complaints from Query_Desk appear as read-only previews (RED/YELLOW/GREEN)
//   - Clicking a complaint opens the existing detail/update modal (Update_1, Update_2...)
//   - Closing complaints happens ONLY in Complaint Desk
// =========================================================================

let CAL_STATE = {
  cache: null,
  monthCursor: '',       // 'yyyy-MM'
  selectedDate: '',      // 'yyyy-MM-dd'
  activeTask: null,
  pendingTagMobs: []
};

function calInjectStyles_() {
  if (document.getElementById('cal-hyb-styles')) return;
  const st = document.createElement('style');
  st.id = 'cal-hyb-styles';
  st.textContent = `
    .cal-hdr { display:flex; flex-wrap:wrap; gap:10px; justify-content:space-between; align-items:center; margin-bottom:10px; }
    .cal-nav { display:flex; gap:6px; align-items:center; flex-wrap:wrap; }
    .cal-grid { display:grid; grid-template-columns:repeat(7, minmax(0, 1fr)); gap:6px; margin-bottom:12px; }
    .cal-dow { text-align:center; font-size:11px; font-weight:800; color:#475569; padding:4px 0; }
    .cal-cell {
      background:#fff; border:1px solid #cbd5e1; border-radius:9px; min-height:112px;
      padding:6px; display:flex; flex-direction:column; gap:4px; cursor:pointer;
    }
    .cal-cell.muted-day { background:#f8fafc; opacity:.6; }
    .cal-cell.today-day { border-color:#b91c1c; box-shadow:0 0 0 1px #b91c1c; }
    .cal-cell.sel-day { background:#fef2f2; border-color:#0f172a; }
    .cal-day-num { display:flex; justify-content:space-between; align-items:center; font-size:12px; font-weight:800; color:#0f172a; }
    .cal-pill {
      font-size:10.5px; line-height:1.25; padding:3px 6px; border-radius:6px;
      white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-weight:600;
    }
    .cal-pill.task-pending { background:#fef3c7; color:#92400e; border-left:3px solid #d97706; }
    .cal-pill.task-red-pending { background:#fee2e2; color:#991b1b; border-left:3px solid #dc2626; }
    .cal-pill.task-approved { background:#dcfce7; color:#166534; border-left:3px solid #16a34a; text-decoration:line-through; }
    .cal-pill.cmp-RED { background:#fee2e2; color:#991b1b; border:1px dashed #dc2626; }
    .cal-pill.cmp-YELLOW { background:#fef9c3; color:#854d0e; border:1px dashed #ca8a04; }
    .cal-pill.cmp-GREEN { background:#dcfce7; color:#166534; border:1px dashed #16a34a; }

    .cal-day-panel {
      background:#fff; border:1px solid #cbd5e1; border-radius:12px; padding:12px;
    }
    .cal-item-row {
      display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;
      padding:8px 10px; border:1px solid #e2e8f0; border-radius:8px; margin-bottom:6px; cursor:pointer;
    }
    .cal-item-row:hover { background:#f8fafc; }
    .cal-modal-bg {
      position:fixed; inset:0; background:rgba(15,23,42,.55); z-index:9999;
      display:flex; align-items:center; justify-content:center; padding:12px;
    }
    .cal-modal {
      background:#fff; border-radius:12px; width:100%; max-width:480px; padding:16px;
      box-shadow:0 20px 45px rgba(15,23,42,.3);
    }
    .cal-modal label { display:block; font-size:12px; font-weight:700; color:#334155; margin:8px 0 3px; }
    .cal-modal input, .cal-modal select, .cal-modal textarea {
      width:100%; box-sizing:border-box; padding:8px; border:1px solid #cbd5e1; border-radius:7px; font-size:13px;
    }
    @media (max-width: 768px) {
      .cal-grid { grid-template-columns:repeat(2, minmax(0, 1fr)); }
      .cal-dow { display:none; }
    }
  `;
  document.head.appendChild(st);
}

function calEsc_(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function calTodayIso_() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function calShiftMonth_(ym, delta) {
  const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return calTodayIso_().slice(0, 7);
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1 + delta, 1));
  return dt.toISOString().slice(0, 7);
}

async function loadCalendarHybridTab() {
  calInjectStyles_();
  const el = document.getElementById('tabContent');
  el.innerHTML = '<p class="muted">Calendar + Complaint Hybrid load ho raha hai...</p>';

  if (STATE.user && STATE.user.role === 'ADMIN' && typeof ensureTagDirectory === 'function') {
    await ensureTagDirectory();
  }

  const today = calTodayIso_();
  if (!CAL_STATE.selectedDate) CAL_STATE.selectedDate = today;
  if (!CAL_STATE.monthCursor) CAL_STATE.monthCursor = CAL_STATE.selectedDate.slice(0, 7);

  const res = await apiCall({
    action: 'getCalendarHybrid',
    mobile: STATE.user.mobile,
    role: STATE.user.role,
    date: CAL_STATE.selectedDate
  });

  if (!res.ok) {
    el.innerHTML = `<p class="msg-err">${calEsc_(res.error || 'Calendar load failed')}</p>`;
    return;
  }

  CAL_STATE.cache = res;
  renderCalendarHybrid_();
}

function calPrevMonth() { CAL_STATE.monthCursor = calShiftMonth_(CAL_STATE.monthCursor, -1); renderCalendarHybrid_(); }
function calNextMonth() { CAL_STATE.monthCursor = calShiftMonth_(CAL_STATE.monthCursor, 1); renderCalendarHybrid_(); }
function calGoToday() {
  const t = (CAL_STATE.cache && CAL_STATE.cache.todayIst) || calTodayIso_();
  CAL_STATE.selectedDate = t;
  CAL_STATE.monthCursor = t.slice(0, 7);
  renderCalendarHybrid_();
}

function calSelectDate(dateIso) {
  CAL_STATE.selectedDate = dateIso;
  CAL_STATE.monthCursor = dateIso.slice(0, 7);
  renderCalendarHybrid_();
}

function renderCalendarHybrid_() {
  const el = document.getElementById('tabContent');
  const c = CAL_STATE.cache;
  if (!c) return;

  const isAdmin = !!c.isAdmin;
  const ym = CAL_STATE.monthCursor || calTodayIso_().slice(0, 7);
  const [yr, mo] = ym.split('-').map(Number);
  const firstDow = new Date(Date.UTC(yr, mo - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
  const monthTitle = new Date(Date.UTC(yr, mo - 1, 15)).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });

  const tasksByDate = {};
  (c.tasks || []).forEach(t => {
    if (!t.date) return;
    if (!tasksByDate[t.date]) tasksByDate[t.date] = [];
    tasksByDate[t.date].push(t);
  });

  const cmpsByDate = {};
  (c.complaintMirrors || []).forEach(cm => {
    if (!cm.date) return;
    if (!cmpsByDate[cm.date]) cmpsByDate[cm.date] = [];
    cmpsByDate[cm.date].push(cm);
  });

  const cells = [];
  for (let b = 0; b < firstDow; b++) {
    cells.push(`<div class="cal-cell muted-day"></div>`);
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${ym}-${String(d).padStart(2, '0')}`;
    const dayTasks = tasksByDate[iso] || [];
    const dayCmps = cmpsByDate[iso] || [];
    const isToday = iso === c.todayIst;
    const isSel = iso === CAL_STATE.selectedDate;

    const pills = [
      ...dayTasks.slice(0, 3).map(t => {
        const cls = t.status === 'APPROVED' ? 'task-approved' : (t.priority === 'RED' ? 'task-red-pending' : 'task-pending');
        const tick = t.status === 'APPROVED' ? '✓ ' : '• ';
        return `<div class="cal-pill ${cls}" onclick="event.stopPropagation(); calOpenTaskPopup('${calEsc_(t.taskId)}')" title="${calEsc_(t.title)}">${tick}${calEsc_(t.title)}</div>`;
      }),
      ...dayCmps.slice(0, 3).map(cm => {
        const tag = cm.isFollowUp ? 'FU ' : '';
        return `<div class="cal-pill cmp-${cm.status}" onclick="event.stopPropagation(); calOpenComplaintDetail(${cm.rowIndex}, '${calEsc_(cm.code)}')" title="${calEsc_(cm.code)}: ${calEsc_(cm.title)}">📋 ${tag}${calEsc_(cm.code)} ${calEsc_(cm.title)}</div>`;
      })
    ];

    const extraCount = Math.max(0, dayTasks.length - 3) + Math.max(0, dayCmps.length - 3);
    if (extraCount > 0) pills.push(`<small class="muted">+${extraCount} more</small>`);

    cells.push(`
      <div class="cal-cell ${isToday ? 'today-day' : ''} ${isSel ? 'sel-day' : ''}" onclick="calSelectDate('${iso}')">
        <div class="cal-day-num">
          <span>${d}</span>
          <span class="muted" style="font-size:10px;">${dayTasks.length ? 'T:' + dayTasks.length : ''} ${dayCmps.length ? 'C:' + dayCmps.length : ''}</span>
        </div>
        ${pills.join('')}
      </div>
    `);
  }

  const selDate = CAL_STATE.selectedDate;
  const selTasks = tasksByDate[selDate] || [];
  const selCmps = cmpsByDate[selDate] || [];

  el.innerHTML = `
    <div class="cal-hdr">
      <div>
        <h3 style="margin:0;">📅 Calendar + Complaint Preview (${calEsc_(monthTitle)})</h3>
        <small class="muted">${isAdmin ? 'Admin Mode: Own + All Staff Tasks (Approve Popup & Delete Enabled)' : 'Staff Mode: Sirf Aapke Tasks & Tagged Items'}</small>
      </div>
      <div class="cal-nav">
        <button type="button" class="btn-sm" onclick="calPrevMonth()">◀ Prev</button>
        <button type="button" class="btn-sm" onclick="calGoToday()">Today</button>
        <button type="button" class="btn-sm" onclick="calNextMonth()">Next ▶</button>
        <button type="button" class="btn-primary" style="width:auto; padding:7px 14px;" onclick="calOpenCreateModal('${selDate}')">+ Add Task</button>
      </div>
    </div>

    <div class="cal-grid">
      <div class="cal-dow">Sun</div><div class="cal-dow">Mon</div><div class="cal-dow">Tue</div>
      <div class="cal-dow">Wed</div><div class="cal-dow">Thu</div><div class="cal-dow">Fri</div><div class="cal-dow">Sat</div>
      ${cells.join('')}
    </div>

    <div class="cal-day-panel">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
        <strong>📌 Selected Date: ${calEsc_(selDate)}</strong>
        <button type="button" class="btn-sm" onclick="calOpenCreateModal('${selDate}')">+ Add Point-Wise Task</button>
      </div>

      <div style="font-size:12px; font-weight:700; color:#334155; margin:6px 0 4px;">Tasks (${selTasks.length})</div>
      ${selTasks.length ? selTasks.map(t => `
        <div class="cal-item-row" onclick="calOpenTaskPopup('${calEsc_(t.taskId)}')">
          <div>
            <b>${t.status === 'APPROVED' ? '✅' : '⏳'} ${calEsc_(t.title)}</b>
            <span class="cmp-badge cmp-b-${t.status === 'APPROVED' ? 'GREEN' : t.priority}">${t.status === 'APPROVED' ? 'APPROVED' : t.priority}</span>
            <div style="font-size:11px; color:#64748b;">${calEsc_(t.taskId)} · By: ${calEsc_(t.createdByName)}${t.approvedBy ? ' · Approved by: ' + calEsc_(t.approvedBy) : ''}</div>
          </div>
          <span class="btn-sm">${isAdmin ? 'Approve / Manage' : 'View'}</span>
        </div>
      `).join('') : '<p class="muted" style="font-size:12px;">Is date par koi task nahi hai.</p>'}

      <div style="font-size:12px; font-weight:700; color:#334155; margin:10px 0 4px;">Complaints Mirror — Read-Only (${selCmps.length})</div>
      ${selCmps.length ? selCmps.map(cm => `
        <div class="cal-item-row" onclick="calOpenComplaintDetail(${cm.rowIndex}, '${calEsc_(cm.code)}')">
          <div>
            <b>📋 ${calEsc_(cm.code)} · ${calEsc_(cm.title)}</b>
            <span class="cmp-badge cmp-b-${cm.status}">${cm.status}</span>
            ${cm.isFollowUp ? '<span class="cmp-badge cmp-b-FU">Follow-Up</span>' : ''}
            <div style="font-size:11px; color:#64748b;">Updates: ${cm.updatesCount} · Last: ${calEsc_(cm.lastUpdatedDisplay)}</div>
          </div>
          <span class="btn-sm">Open Updates ↗</span>
        </div>
      `).join('') : '<p class="muted" style="font-size:12px;">Is date par koi complaint mirror nahi hai.</p>'}
    </div>
  `;
}

function calOpenComplaintDetail(rowIndex, code) {
  // Open existing Complaint Desk detail/update modal if present, else navigate to complaints tab
  if (typeof cmpOpenUpdateModal === 'function' && CMP_STATE && CMP_STATE.cache) {
    const found = (CMP_STATE.cache.items || []).find(it => it.rowIndex === Number(rowIndex));
    if (found) return cmpOpenUpdateModal(found.rowIndex);
  }
  if (typeof switchTab === 'function') {
    if (typeof CMP_STATE !== 'undefined') CMP_STATE.searchQuery = code || '';
    switchTab('complaints');
  }
}

function calCloseModal_() {
  document.getElementById('calModalBg')?.remove();
  CAL_STATE.activeTask = null;
}

function calOpenCreateModal(dateIso) {
  calCloseModal_();
  const isAdmin = !!(CAL_STATE.cache && CAL_STATE.cache.isAdmin);
  CAL_STATE.pendingTagMobs = [];

  const bg = document.createElement('div');
  bg.id = 'calModalBg';
  bg.className = 'cal-modal-bg';
  bg.innerHTML = `
    <div class="cal-modal">
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <strong>+ Add Calendar Task</strong>
        <button type="button" class="btn-sm" onclick="calCloseModal_()">✕</button>
      </div>
      <label>Date</label>
      <input id="calNewDate" type="date" value="${calEsc_(dateIso || calTodayIso_())}" />
      <label>Task Title</label>
      <input id="calNewTitle" placeholder="e.g. Staff roster review" />
      <label>Priority</label>
      <select id="calNewPriority">
        <option value="YELLOW">YELLOW</option>
        <option value="RED">RED</option>
      </select>
      <label>Notes (Optional)</label>
      <textarea id="calNewNotes" rows="2" placeholder="Short details..."></textarea>
      ${isAdmin ? `
        <div style="margin-top:8px;">
          <button type="button" class="btn-sm" onclick="calPickTagsForNew()">🏷️ <span id="calNewTagLbl">Tag Staff (Optional)</span></button>
        </div>
      ` : ''}
      <div style="display:flex; gap:8px; margin-top:12px;">
        <button type="button" class="btn-primary" style="flex:1;" onclick="calSubmitNewTask()">Save Task</button>
        <button type="button" class="btn-sm" onclick="calCloseModal_()">Cancel</button>
      </div>
    </div>
  `;
  document.body.appendChild(bg);
}

function calPickTagsForNew() {
  if (typeof openTagPicker !== 'function') return;
  openTagPicker({
    title: 'Tag Staff for Calendar Task',
    existingMobiles: CAL_STATE.pendingTagMobs,
    onSave: mobs => {
      CAL_STATE.pendingTagMobs = mobs;
      const lbl = document.getElementById('calNewTagLbl');
      if (lbl) lbl.textContent = mobs.length ? `${mobs.length} Tagged` : 'Tag Staff (Optional)';
    }
  });
}

async function calSubmitNewTask() {
  const date = (document.getElementById('calNewDate')?.value || '').trim();
  const title = (document.getElementById('calNewTitle')?.value || '').trim();
  const priority = document.getElementById('calNewPriority')?.value || 'YELLOW';
  const notes = (document.getElementById('calNewNotes')?.value || '').trim();
  if (!title || !date) return showToast('Date aur Task title bharein');

  const res = await apiCall({
    action: 'createCalendarTask',
    mobile: STATE.user.mobile,
    userName: STATE.user.name,
    role: STATE.user.role,
    date, title, priority, notes,
    taggedMobiles: CAL_STATE.pendingTagMobs.join(',')
  });
  if (!res.ok) return showToast(res.error || 'Task save failed');
  calCloseModal_();
  CAL_STATE.selectedDate = date;
  showToast(`Saved ${res.taskId}`);
  loadCalendarHybridTab();
}

function calOpenTaskPopup(taskId) {
  const t = ((CAL_STATE.cache && CAL_STATE.cache.tasks) || []).find(x => x.taskId === taskId);
  if (!t) return;
  calCloseModal_();
  CAL_STATE.activeTask = t;
  const isAdmin = !!(CAL_STATE.cache && CAL_STATE.cache.isAdmin);

  const bg = document.createElement('div');
  bg.id = 'calModalBg';
  bg.className = 'cal-modal-bg';
  bg.innerHTML = `
    <div class="cal-modal">
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <strong>${calEsc_(t.taskId)} · ${calEsc_(t.title)}</strong>
        <button type="button" class="btn-sm" onclick="calCloseModal_()">✕</button>
      </div>
      <div style="font-size:12px; color:#475569; margin-top:6px;">
        Date: <b>${calEsc_(t.date)}</b> · Priority: <b>${calEsc_(t.priority)}</b> · Status: <b>${calEsc_(t.status)}</b><br>
        Created by: <b>${calEsc_(t.createdByName)}</b> (${calEsc_(t.createdByMobile)})
        ${t.approvedBy ? `<br>Approved by: <b>${calEsc_(t.approvedBy)}</b> at ${calEsc_(t.approvedAt)}` : ''}
      </div>
      ${t.notes ? `<p style="background:#f8fafc; padding:8px; border-radius:7px; font-size:13px; margin-top:8px;">${calEsc_(t.notes)}</p>` : ''}
      <div style="display:flex; flex-wrap:wrap; gap:8px; margin-top:14px;">
        ${isAdmin ? `
          <button type="button" class="btn-primary" style="width:auto; padding:8px 14px; background:#16a34a;" onclick="calApproveActive('${t.status === 'APPROVED' ? 'PENDING' : 'APPROVED'}')">
            ${t.status === 'APPROVED' ? '↩ Re-open (Pending)' : '✓ Approve / Tick'}
          </button>
          <button type="button" class="btn-sm" onclick="calTagActive()">🏷️ Tag Staff</button>
          <button type="button" class="btn-sm" style="background:#fee2e2; color:#991b1b; border-color:#fca5a5;" onclick="calDeleteActive()">🗑️ Delete</button>
        ` : `<small class="muted">Approval aur Delete sirf Admin ke paas hai.</small>`}
        <button type="button" class="btn-sm" style="margin-left:auto;" onclick="calCloseModal_()">Close</button>
      </div>
    </div>
  `;
  document.body.appendChild(bg);
}

async function calApproveActive(nextStatus) {
  const t = CAL_STATE.activeTask;
  if (!t) return;
  const res = await apiCall({
    action: 'approveCalendarTask',
    taskId: t.taskId, rowIndex: t.rowIndex, status: nextStatus,
    mobile: STATE.user.mobile, userName: STATE.user.name, role: STATE.user.role
  });
  if (!res.ok) return showToast(res.error || 'Approve failed');
  calCloseModal_();
  showToast(nextStatus === 'APPROVED' ? 'Task Approved!' : 'Task Re-opened');
  loadCalendarHybridTab();
}

function calTagActive() {
  const t = CAL_STATE.activeTask;
  if (!t || typeof openTagPicker !== 'function') return;
  openTagPicker({
    title: `Tag Staff — ${t.taskId}`,
    existingMobiles: t.taggedMobiles || [],
    onSave: async mobs => {
      const res = await apiCall({
        action: 'tagCalendarTask',
        taskId: t.taskId, rowIndex: t.rowIndex, taggedMobiles: mobs.join(','),
        mobile: STATE.user.mobile, role: STATE.user.role
      });
      if (!res.ok) return showToast(res.error || 'Tag failed');
      calCloseModal_();
      showToast('Tags updated!');
      loadCalendarHybridTab();
    }
  });
}

async function calDeleteActive() {
  const t = CAL_STATE.activeTask;
  if (!t) return;
  if (!confirm(`${t.taskId} (${t.title}) ko permanently delete karein?`)) return;
  const res = await apiCall({
    action: 'deleteCalendarTask',
    taskId: t.taskId, rowIndex: t.rowIndex,
    mobile: STATE.user.mobile, role: STATE.user.role
  });
  if (!res.ok) return showToast(res.error || 'Delete failed');
  calCloseModal_();
  showToast('Task deleted');
  loadCalendarHybridTab();
}
