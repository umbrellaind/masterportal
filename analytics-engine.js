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
      <div class="kpi-card"><div class="label">Recovered (Aaya)</div><div class="val" style="color:#166534;">₹${k.totalRecoveredAmount.toLocaleString('en-IN')} <small style="font-size:13px;">(${k.overallPaidPct || 0}%)</small></div></div>
      <div class="kpi-card"><div class="label">Pending (Bacha Hai)</div><div class="val" style="color:#b91c1c;">₹${k.totalPendingAmount.toLocaleString('en-IN')} <small style="font-size:13px;">(${k.overallPendingPct || 0}%)</small></div></div>
      <div class="kpi-card"><div class="label">Payment Pending Hospitals</div><div class="val">${k.paymentPendingHospitals}</div></div>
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
        <thead>
          <tr>
            <th>Hospital</th>
            <th>Associate</th>
            <th>Stage</th>
            <th>Total Fee</th>
            <th>Aaya (Paid %)</th>
            <th>Bacha Hai (Pending %)</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody id="anTableBody"></tbody>
      </table>
    </div>

    <div class="mobile-cards" id="anMobileCards"></div>
  `;
  filterAnalyticsTable();
}

function getPaymentBehindWorkWarn(h) {
  const st = String(h.stage || '').toLowerCase();
  const paidPct = Number(h.paidPct || 0);
  // Stage expectation vs actual payment %
  if (st.includes('certified') && paidPct < 100) return '⚠️ Payment Behind Work (Certified par 100% nahi aaya)';
  if ((st.includes('4.') || st.includes('onsite')) && paidPct < 75) return '⚠️ Payment Behind Work (Onsite par 75% se kam)';
  if ((st.includes('3.') || st.includes('2.') || st.includes('desktop')) && paidPct < 50) return '⚠️ Payment Behind Work (Desktop stage par 50% se kam)';
  return '';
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

  document.getElementById('anTableBody').innerHTML = filtered.map(h => {
    const warn = getPaymentBehindWorkWarn(h);
    return `
      <tr>
        <td><b>${h.name}</b>${warn ? `<br><small style="color:#b91c1c; font-weight:700;">${warn}</small>` : ''}</td>
        <td>${h.agent}</td>
        <td>${h.stage}</td>
        <td>₹${h.fee.toLocaleString('en-IN')}</td>
        <td style="color:#166534; font-weight:700;">₹${h.paid.toLocaleString('en-IN')} (${h.paidPct}%) <small class="muted">[${h.milestoneLabel}]</small></td>
        <td style="color:${h.balance > 0 ? '#b91c1c' : '#166534'}; font-weight:700;">₹${h.balance.toLocaleString('en-IN')} (${h.pendingPct}%)</td>
        <td><button type="button" class="btn-sm" onclick='copySingleHospitalWA(${JSON.stringify(h)})'>WA Copy</button></td>
      </tr>
    `;
  }).join('');

  const mEl = document.getElementById('anMobileCards');
  if (mEl) {
    mEl.innerHTML = filtered.map(h => {
      const warn = getPaymentBehindWorkWarn(h);
      return `
        <div class="m-card">
          <div class="m-card-top">
            <span class="st-YELLOW">${h.stage}</span>
            <b style="color:${h.balance > 0 ? '#b91c1c' : '#166534'};">Bacha: ₹${h.balance.toLocaleString('en-IN')} (${h.pendingPct}%)</b>
          </div>
          <div class="m-card-title">${h.name}</div>
          <div class="m-card-sub">
            Associate: <b>${h.agent}</b> · Total: ₹${h.fee.toLocaleString('en-IN')}<br>
            <span style="color:#166534; font-weight:700;">Aaya: ₹${h.paid.toLocaleString('en-IN')} (${h.paidPct}% · ${h.milestoneLabel})</span>
            ${warn ? `<br><span style="color:#b91c1c; font-weight:700;">${warn}</span>` : ''}
          </div>
          <div class="m-card-actions">
            <button type="button" class="btn-sm" onclick='copySingleHospitalWA(${JSON.stringify(h)})'>📋 WA Copy</button>
          </div>
        </div>
      `;
    }).join('') || '<p class="muted">Koi hospital record nahi mila.</p>';
  }
}

function copySingleHospitalWA(h) {
  const warn = getPaymentBehindWorkWarn(h);
  const lines = [
    `*Umbrella Payment Update*`,
    `🏥 *Hospital:* ${h.name}`,
    `📌 *Work Stage:* ${h.stage}`,
    `💰 *Total Fee:* ₹${Number(h.fee).toLocaleString('en-IN')}`,
    `✅ *Aaya (Paid):* ₹${Number(h.paid).toLocaleString('en-IN')} (${h.paidPct}% · Milestone ${h.milestoneLabel})`,
    `⏳ *Bacha Hai (Balance):* ₹${Number(h.balance).toLocaleString('en-IN')} (${h.pendingPct}%)`
  ];
  if (warn) {
    lines.push(`🚨 *Status:* Payment is behind work (${h.stage} par sirf ${h.paidPct}% aaya hai).`);
  }
  lines.push(`Kripya pending milestone payment clear karwayein.`);
  copyText(lines.join('\n'), 'WhatsApp message');
}

function copyWhatsAppFinanceSummary() {
  const ag = document.getElementById('anAgent')?.value || (ANALYTICS_DATA.isAdmin ? 'All Team' : STATE.user.name);
  const rows = ANALYTICS_DATA.hospitals.filter(h => !document.getElementById('anAgent')?.value || h.agent === ag);
  const totalFee = rows.reduce((s, h) => s + Number(h.fee || 0), 0);
  const totalPaid = rows.reduce((s, h) => s + Number(h.paid || 0), 0);
  const totalBal = Math.max(0, totalFee - totalPaid);
  const paidPct = totalFee > 0 ? Math.round((totalPaid / totalFee) * 100) : 0;
  const pendPct = totalFee > 0 ? Math.max(0, 100 - paidPct) : 0;

  const behindRows = rows.filter(h => getPaymentBehindWorkWarn(h));
  const pendingRows = rows.filter(h => h.balance > 0);
  const topLines = pendingRows.slice(0, 12).map((h, i) => {
    const flag = getPaymentBehindWorkWarn(h) ? ' ⚠️ Payment Behind Work' : '';
    return `${i + 1}. ${h.name} (${h.stage}) — Aaya: ${h.paidPct}% | Bacha: ₹${h.balance.toLocaleString('en-IN')} (${h.pendingPct}%)${flag}`;
  }).join('\n');

  const msg = [
    `*Umbrella Finance & Milestone Summary (${ag})*`,
    `• Total Hospitals: ${rows.length}`,
    `• Total Fee: ₹${totalFee.toLocaleString('en-IN')}`,
    `• ✅ Aaya (Recovered): ₹${totalPaid.toLocaleString('en-IN')} (${paidPct}%)`,
    `• ⏳ Bacha Hai (Pending): ₹${totalBal.toLocaleString('en-IN')} (${pendPct}%)`,
    `• ⚠️ Payment Behind Work: ${behindRows.length} Hospitals`,
    ``,
    `*Hospital-wise Status:*`,
    topLines || 'None'
  ].join('\n');

  copyText(msg, 'WhatsApp Finance Summary');
}
