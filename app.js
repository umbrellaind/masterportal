const API_URL = 'https://script.google.com/macros/s/AKfycbyJrAzjtgs9bqEK5xn9G48Pap6jjpZjb3yBcwdKxv8ngjYsvCt4hk_gwWlIY2Mv3dMx/exec';

let STATE = {
  user: null,
  portals: [],
  notifications: [],
  activeTab: 'portals',
  viewerPortal: null
};

async function apiCall(payload) {
  const res = await fetch(API_URL, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
  return await res.json();
}

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  setTimeout(() => t.classList.add('hidden'), 2400);
}

function copyText(text, label) {
  navigator.clipboard.writeText(String(text || '')).then(() => showToast((label || 'Text') + ' copied!'));
}

function getSoftGPS() {
  return new Promise(resolve => {
    if (!navigator.geolocation) return resolve({ gpsStatus: 'Denied', gpsCoords: '' });
    navigator.geolocation.getCurrentPosition(
      pos => resolve({ gpsStatus: 'Verified', gpsCoords: pos.coords.latitude.toFixed(5) + ',' + pos.coords.longitude.toFixed(5) }),
      () => resolve({ gpsStatus: 'Denied', gpsCoords: '' }),
      { timeout: 4500 }
    );
  });
}

async function handleLogin() {
  const mobile = document.getElementById('loginMobile').value.trim();
  const password = document.getElementById('loginPassword').value.trim();
  const msg = document.getElementById('loginMsg');
  msg.textContent = 'Signing in...';

  const gps = await getSoftGPS();
  const data = await apiCall({ action: 'login', mobile, password, ...gps });
  if (!data.ok) { msg.textContent = data.error || 'Login failed'; return; }

  STATE.user = data.user;
  STATE.portals = data.portals || [];
  STATE.notifications = data.notifications || [];
  localStorage.setItem('UMBRELLA_MASTER_SESSION', JSON.stringify({ user: STATE.user, gps }));

  initAppUI(gps.gpsStatus);
}

function initAppUI(gpsStatus) {
  document.getElementById('loginView').classList.add('hidden');
  document.getElementById('appView').classList.remove('hidden');
  document.getElementById('userGreeting').textContent = `${STATE.user.name} (${STATE.user.role})`;

  const pill = document.getElementById('gpsPill');
  pill.textContent = gpsStatus === 'Verified' ? '📍 GPS Verified' : '📍 GPS Denied';
  pill.className = 'pill ' + (gpsStatus === 'Verified' ? 'ok' : 'warn');

  updateNotifUI();
  renderTabs();

  const role = STATE.user.role;
  STATE.activeTab = (role === 'ADMIN' || role === 'ASSOCIATE' || role === 'OPERATOR') ? 'analytics' : 'complaints';
  switchTab(STATE.activeTab);
}

function renderTabs() {
  const role = STATE.user.role;
  const tabs = [];
  if (role === 'ADMIN' || role === 'ASSOCIATE' || role === 'OPERATOR') {
    tabs.push({ id: 'analytics', label: '📊 Business Analytics' });
  }
  tabs.push({ id: 'complaints', label: '📋 Query & Complaint Desk' });
  tabs.push({ id: 'portals', label: '🚀 My Portals' });
  tabs.push({ id: 'training', label: '🎓 Training Summary' });
  tabs.push({ id: 'roster', label: '🗓️ Field Roster' });

  document.getElementById('mainTabs').innerHTML = tabs.map(t =>
    `<button class="tab-btn" id="tab-${t.id}" onclick="switchTab('${t.id}')">${t.label}</button>`
  ).join('');
}

function switchTab(tabId) {
  STATE.activeTab = tabId;
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  const activeBtn = document.getElementById('tab-' + tabId);
  if (activeBtn) activeBtn.classList.add('active');

  if (tabId === 'analytics') loadAnalyticsTab();
  else if (tabId === 'complaints') loadComplaintsTab();
  else if (tabId === 'portals') renderPortalsTab();
  else if (tabId === 'training') loadTrainingTab();
  else if (tabId === 'roster') loadRosterTab();
}

function renderPortalsTab() {
  const el = document.getElementById('tabContent');
  if (!STATE.portals.length) { el.innerHTML = '<p class="muted">Koi portal assigned nahi hai.</p>'; return; }

  el.innerHTML = `<div class="card-grid">` + STATE.portals.map((p, idx) => `
    <div class="portal-card">
      <strong>${p.name}</strong>
      <span class="muted">${p.desc || p.id}</span>
      <div class="cred-row">
        <span>ID: <b>${p.userId || '-'}</b></span>
        <button class="btn-sm" onclick="copyText('${p.userId}', 'ID')">Copy ID</button>
      </div>
      <div class="cred-row">
        <span>Pass: <b id="pwd-${idx}">••••••</b></span>
        <div>
          <button class="btn-sm" onclick="togglePwd(${idx}, '${p.password}')">👁</button>
          <button class="btn-sm" onclick="copyText('${p.password}', 'Password')">Copy Pass</button>
        </div>
      </div>
      <div style="display:flex; gap:6px; margin-top:4px;">
        <button class="btn-primary" style="flex:1; padding:8px;" onclick="openPortalViewer(${idx})">Open Inside Portal</button>
        <a href="${p.url}" target="_blank" class="btn-sm" style="display:flex; align-items:center;">↗</a>
      </div>
    </div>
  `).join('') + `</div>`;
}

function togglePwd(idx, realPwd) {
  const el = document.getElementById('pwd-' + idx);
  el.textContent = el.textContent.includes('•') ? (realPwd || '-') : '••••••';
}

function openPortalViewer(idx) {
  const p = STATE.portals[idx];
  STATE.viewerPortal = p;
  document.getElementById('viewerTitle').textContent = p.name;
  document.getElementById('viewerFrame').src = p.url;
  document.getElementById('viewerExtLink').href = p.url;
  document.getElementById('portalViewer').classList.remove('hidden');
}

function closePortalViewer() {
  document.getElementById('portalViewer').classList.add('hidden');
  document.getElementById('viewerFrame').src = '';
}
function reloadViewer() {
  const f = document.getElementById('viewerFrame');
  f.src = f.src;
}
function copyViewerCred(type) {
  if (!STATE.viewerPortal) return;
  copyText(type === 'id' ? STATE.viewerPortal.userId : STATE.viewerPortal.password, type.toUpperCase());
}

function updateNotifUI() {
  const unread = STATE.notifications.filter(n => n.unread).length;
  document.getElementById('notifCount').textContent = unread;
  document.getElementById('notifList').innerHTML = STATE.notifications.map(n =>
    `<div style="padding:8px; border-bottom:1px solid #eee; background:${n.unread ? '#fef2f2' : '#fff'}">
      <b>${n.title}</b><div style="font-size:12px;">${n.message}</div><small class="muted">${n.time}</small>
    </div>`
  ).join('') || '<p class="muted">No notifications</p>';
}
function toggleNotifDrawer() { document.getElementById('notifDrawer').classList.toggle('hidden'); }
async function markAllRead() {
  await apiCall({ action: 'markNotificationsRead', mobile: STATE.user.mobile });
  STATE.notifications.forEach(n => n.unread = false);
  updateNotifUI();
}
function refreshAllData() { switchTab(STATE.activeTab); showToast('Refreshed'); }
function logoutUser() { localStorage.removeItem('UMBRELLA_MASTER_SESSION'); location.reload(); }

window.onload = async () => {
  const saved = localStorage.getItem('UMBRELLA_MASTER_SESSION');
  if (!saved) return;
  const parsed = JSON.parse(saved);
  STATE.user = parsed.user;
  const init = await apiCall({ action: 'getDashboardInit', mobile: STATE.user.mobile, role: STATE.user.role });
  if (init.ok) {
    STATE.portals = init.portals || [];
    STATE.notifications = init.notifications || [];
    initAppUI(parsed.gps ? parsed.gps.gpsStatus : 'Denied');
  }
};
