let ANALYTICS_DATA = null;

async function loadAnalyticsTab(force = false) {
  const el = document.getElementById('tabContent');
  el.innerHTML = '<p class="muted">Live business analytics load ho raha hai...</p>';
  const res = await apiCall({
    action: 'getBusinessAnalytics',
    mobile: STATE.user.mobile,
    role: STATE.user.role,
    sheetColumn: STATE.user.sheetColumn,
    forceRefresh: force
  });
  if (!res.ok) { el.innerHTML = `<p class="msg-err">${res.error}</p>`; return; }
  ANALYTICS_DATA = res;
  renderAnalyticsView();
}

function renderAnalyticsView() {
  const d = ANALYTICS_DATA;
  const k = d.kpis;
  const agents = [...new Set(d.hospitals.map(h => h.agent))].sort();
  const stages = [...new Set(d.hospitals.map(h => h.stage))].sort();

  const el = document.getElementById('tabContent');
  el.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card"><div class="label">Targets Pending</div><div class="val">${k.targetsPending}</div></div>
      <div class="kpi-card"><div class="label">Active Hospitals</div><div class="val">${k.totalHospitals}</div></div>
      <div class="kpi-card"><div class="label">Payment Pending (Count)</div><div class="val">${k.paymentPendingHospitals}</div></div>
      <div class="kpi-card"><div class="label">Pending Amount</div><div class="val" style="color:#b91c1c;">₹${k.totalPendingAmount.toLocaleString('en-IN')}</div></div>
      <div class="kpi-card"><div class="label">Recovered Amount</div><div class="val" style="color:#166534;">₹${k.totalRecoveredAmount.toLocaleString('en-IN')}</div></div>
      ${d.isAdmin ? `<div class="kpi-card"><div class="label">Today's GPS</div><div class="val">${k.gpsSummary.verified} ✅ / ${k.gpsSummary.denied} ❌</div></div>` : ''}
    </div>

    <div class="filter-bar">
      <input id="anSearch" placeholder="Search hospital..." oninput="filterAnalyticsTable()" />
      ${d.isAdmin ? `<select id="anAgent" onchange="filterAnalyticsTable()"><option value="">All Associates</option>${agents.map(a => `<option>${a}</option>`).join('')}</select>` : ''}
      <select id="anStage" onchange="filterAnalyticsTable()"><option value="">All Stages</option>${stages.map(s => `<option>${s}</option>`).join('')}</select>
      <select id="anPay" onchange="filterAnalyticsTable()"><option value="">All Payments</option><option value="PENDING">Only Balance > 0</option><option value="HIGH">Balance > ₹50,000</option></select>
      <button type="button" class="btn-sm" onclick="copyWhatsAppFinanceSummary()">📋 Copy WhatsApp Finance Summary</button>
      <button type="button" class="btn-sm" onclick="loadAnalyticsTab(true)">↻ Live Sync</button>
    </div>

    <div class="excel-wrap">
      <table class="excel-table">
        <thead><tr><th>Hospital</th><th>Associate</th><th>Stage</th><th>Total Fee</th><th>Paid</th><th>Balance</th><th>Action</th></tr></thead>
        <tbody id="anTableBody"></tbody>
      </table>
    </div>

    <div class="mobile-cards" id="anMobileCards"></div>
  `;
  filterAnalyticsTable();
}

function filterAnalyticsTable() {
  const q = (document.getElementById('anSearch')?.value || '').toLowerCase();
  const ag = document.getElementById('anAgent')?.value || '';
  const st = document.getElementById('anStage')?.value || '';
  const py = document.getElementById('anPay')?.value || '';

  const filtered = ANALYTICS_DATA.hospitals.filter(h => {
    if (q && !h.name.toLowerCase().includes(q)) return false;
    if (ag && h.agent !== ag) return false;
    if (st && h.stage !== st) return false;
    if (py === 'PENDING' && h.balance <= 0) return false;
    if (py === 'HIGH' && h.balance <= 50000) return false;
    return true;
  });

  document.getElementById('anTableBody').innerHTML = filtered.map(h => `
    <tr>
      <td><b>${h.name}</b></td>
      <td>${h.agent}</td>
      <td>${h.stage}</td>
      <td>₹${h.fee.toLocaleString('en-IN')}</td>
      <td>₹${h.paid.toLocaleString('en-IN')}</td>
      <td style="color:${h.balance > 0 ? '#b91c1c' : '#166534'}; font-weight:700;">₹${h.balance.toLocaleString('en-IN')}</td>
      <td><button type="button" class="btn-sm" onclick="copySingleHospitalWA('${h.name.replace(/'/g,'')}', '${h.stage}', ${h.balance})">WA Copy</button></td>
    </tr>
  `).join('');

  const mEl = document.getElementById('anMobileCards');
  if (mEl) {
    mEl.innerHTML = filtered.map(h => `
      <div class="m-card">
        <div class="m-card-top">
          <span class="st-YELLOW">${h.stage}</span>
          <b style="color:${h.balance > 0 ? '#b91c1c' : '#166534'};">Bal: ₹${h.balance.toLocaleString('en-IN')}</b>
        </div>
        <div class="m-card-title">${h.name}</div>
        <div class="m-card-sub">
          Associate: <b>${h.agent}</b> · Fee: ₹${h.fee.toLocaleString('en-IN')} · Paid: ₹${h.paid.toLocaleString('en-IN')}
        </div>
        <div class="m-card-actions">
          <button type="button" class="btn-sm" onclick="copySingleHospitalWA('${h.name.replace(/'/g,'')}', '${h.stage}', ${h.balance})">📋 WA Copy</button>
        </div>
      </div>
    `).join('') || '<p class="muted">Koi hospital record nahi mila.</p>';
  }
}

function copySingleHospitalWA(name, stage, bal) {
  const msg = `*Umbrella Update*\n🏥 Hospital: ${name}\n📌 Stage: ${stage}\n💰 Pending Payment: ₹${bal.toLocaleString('en-IN')}\nKripya update share karein.`;
  copyText(msg, 'WhatsApp message');
}

function copyWhatsAppFinanceSummary() {
  const ag = document.getElementById('anAgent')?.value || (ANALYTICS_DATA.isAdmin ? 'All Team' : STATE.user.name);
  const rows = ANALYTICS_DATA.hospitals.filter(h => !document.getElementById('anAgent')?.value || h.agent === ag);
  const pendingRows = rows.filter(h => h.balance > 0);
  const totalBal = pendingRows.reduce((s, h) => s + h.balance, 0);
  const lines = pendingRows.slice(0, 10).map((h, i) => `${i + 1}. ${h.name} — ₹${h.balance.toLocaleString('en-IN')}`).join('\n');
  const msg = `*Umbrella Finance Summary (${ag})*\n• Total Hospitals: ${rows.length}\n• Payment Pending: ${pendingRows.length} Hospitals\n• Total Balance: ₹${totalBal.toLocaleString('en-IN')}\n\n*Top Pending:*\n${lines || 'None'}`;
  copyText(msg, 'WhatsApp Finance Summary');
}
