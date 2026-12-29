const API_URL = 'https://script.google.com/macros/s/AKfycbyJrAzjtgs9bqEK5xn9G48Pap6jjpZjb3yBcwdKxv8ngjYsvCt4hk_gwWlIY2Mv3dMx/exec';

const BENGALURU_COORDS = { lat: 12.9716, lng: 77.5946, label: 'Bengaluru (Default)' };

let STATE = {
  user: null,
  portals: [],
  notifications: [],
  tagDirectory: [],
  activeTab: 'portals',
  viewerPortal: null,
  gpsShared: false,
  notifTimer: null
};

let TAG_PICKER_CTX = {
  title: '',
  selectedMobiles: [],
  onSave: null
};

// =========================================================================
// SSO HELPERS (Master Portal -> Child Portals like opsnexpenses)
// =========================================================================
function cleanMobile_(val) {
  return String(val || '').replace(/\D/g, '').slice(-10);
}

function isAdminRole_(user) {
  const u = user || {};
  return String(u.role || '').toUpperCase() === 'ADMIN' || u.isAdmin === true;
}

function saveSsoContext_(user) {
  if (!user) return;
  const mob = cleanMobile_(user.mobile);
  if (mob) {
    localStorage.setItem('umb_sso_mobile', mob);
    localStorage.setItem('userMobile', mob);
  }
  localStorage.setItem('umb_sso_role', String(user.role || ''));
  localStorage.setItem('umb_sso_admin', isAdminRole_(user) ? '1' : '0');
}

function buildPortalSsoUrl(baseUrl, user) {
  const rawUrl = String(baseUrl || '').trim();
  if (!rawUrl) return '';
  const u = user || STATE.user || {};
  const mob = cleanMobile_(u.mobile);
  const role = String(u.role || '');
  const adminFlag = isAdminRole_(u) ? '1' : '0';
  const sep = rawUrl.includes('?') ? '&' : '?';
  return `${rawUrl}${sep}mobile=${encodeURIComponent(mob)}&role=${encodeURIComponent(role)}&admin=${adminFlag}`;
}

function postSsoToFrame(frame, portal, user) {
  if (!frame || !frame.contentWindow) return;
  const u = user || STATE.user || {};
  const p = portal || STATE.viewerPortal || {};
  const payload = {
    type: 'UMBRELLA_SSO',
    mobile: cleanMobile_(u.mobile),
    password: p.password || u.password || '',
    fullName: u.name || '',
    role: u.role || '',
    isAdmin: isAdminRole_(u)
  };
  try {
    frame.contentWindow.postMessage(payload, '*');
  } catch (_) {}
}

async function apiCall(payload) {
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    return await res.json();
  } catch (err) {
    return { ok: false, error: 'Network error: ' + err.message };
  }
}

function showToast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.remove('hidden');
  setTimeout(() => t.classList.add('hidden'), 2600);
}

function copyText(text, label) {
  navigator.clipboard.writeText(String(text || '')).then(() => showToast((label || 'Text') + ' copied!'));
}

function toggleAuthMode(mode) {
  const inBox = document.getElementById('signInFormBox');
  const upBox = document.getElementById('signUpFormBox');
  document.getElementById('loginMsg').textContent = '';
  document.getElementById('suMsg').textContent = '';
  if (mode === 'signup') {
    inBox.classList.add('hidden');
    upBox.classList.remove('hidden');
  } else {
    upBox.classList.add('hidden');
    inBox.classList.remove('hidden');
  }
}

async function handleSignup() {
  const name = document.getElementById('suName').value.trim();
  const mobile = document.getElementById('suMobile').value.trim();
  const hospital = document.getElementById('suHospital').value.trim();
  const password = document.getElementById('suPassword').value.trim();
  const role = document.getElementById('suRole').value;
  const msg = document.getElementById('suMsg');
  msg.style.color = '#b91c1c';
  msg.textContent = 'Sign up submit ho raha hai...';

  const data = await apiCall({ action: 'signupUser', name, mobile, hospital, password, role });
  if (!data.ok) {
    msg.textContent = data.error || 'Sign up failed';
    return;
  }

  msg.style.color = '#166534';
  msg.textContent = data.message || 'Sign up submitted! Admin ke Active karne ke baad login karein.';
  showToast('Sign up submitted (Pending Approval)');
}

// =========================================================================
// REUSABLE SEARCHABLE TAG PICKER (Query Desk + Calendar Roster)
// =========================================================================
async function ensureTagDirectory() {
  if (STATE.tagDirectory && STATE.tagDirectory.length) return STATE.tagDirectory;
  const res = await apiCall({ action: 'getTagUsersDirectory' });
  if (res.ok && res.users) {
    STATE.tagDirectory = res.users;
  }
  return STATE.tagDirectory || [];
}

async function openTagPicker({ title, existingMobiles, onSave }) {
  await ensureTagDirectory();
  const initial = Array.isArray(existingMobiles)
    ? existingMobiles
    : String(existingMobiles || '').split(',').map(x => cleanMobile_(x)).filter(Boolean);

  TAG_PICKER_CTX = {
    title: title || 'Tag Team Member',
    selectedMobiles: [...new Set(initial)],
    onSave: onSave
  };

  document.getElementById('tagPickerTitle').textContent = '🏷️ ' + TAG_PICKER_CTX.title;
  document.getElementById('tagSearchInput').value = '';
  document.getElementById('manualTagMobile').value = '';
  renderSelectedTagChips();
  renderTagDirectoryList();
  document.getElementById('tagPickerModal').classList.remove('hidden');
  setTimeout(() => document.getElementById('tagSearchInput').focus(), 80);
}

function closeTagPicker() {
  document.getElementById('tagPickerModal').classList.add('hidden');
}

function renderSelectedTagChips() {
  const box = document.getElementById('selectedTagChips');
  const dir = STATE.tagDirectory || [];
  if (!TAG_PICKER_CTX.selectedMobiles.length) {
    box.innerHTML = '<small class="muted">Abhi koi select nahi hai — neeche naam search karke tap karein.</small>';
    return;
  }
  box.innerHTML = TAG_PICKER_CTX.selectedMobiles.map(mob => {
    const u = dir.find(x => x.mobile === mob);
    const label = u ? `${u.name} (${mob})` : mob;
    return `<span class="tag-chip">${label} <button type="button" onclick="toggleTagMobile('${mob}')">✕</button></span>`;
  }).join('');
}

function renderTagDirectoryList() {
  const q = (document.getElementById('tagSearchInput')?.value || '').trim().toLowerCase();
  const listEl = document.getElementById('tagDirectoryList');
  const dir = STATE.tagDirectory || [];

  const matches = dir.filter(u => {
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      u.mobile.includes(q) ||
      (u.sheetColumn && u.sheetColumn.toLowerCase().includes(q)) ||
      (u.role && u.role.toLowerCase().includes(q))
    );
  });

  if (!matches.length) {
    listEl.innerHTML = '<div class="muted" style="padding:8px;">Koi matching naam nahi mila. Neeche manual mobile daal sakte hain.</div>';
    return;
  }

  listEl.innerHTML = matches.map(u => {
    const isSel = TAG_PICKER_CTX.selectedMobiles.includes(u.mobile);
    const subBadge = u.sheetColumn || u.role || '';
    return `
      <div class="tag-dir-row ${isSel ? 'selected' : ''}" onclick="toggleTagMobile('${u.mobile}')">
        <div>
          <b>${u.name}</b> <span class="muted">(${u.mobile})</span>
          ${subBadge ? `<span class="tag-role-pill">${subBadge}</span>` : ''}
        </div>
        <span style="font-weight:700; color:${isSel ? '#166534' : '#b91c1c'};">${isSel ? '✅ Selected' : '+ Select'}</span>
      </div>
    `;
  }).join('');
}

function toggleTagMobile(mob) {
  const clean = cleanMobile_(mob);
  if (!clean) return;
  const idx = TAG_PICKER_CTX.selectedMobiles.indexOf(clean);
  if (idx > -1) TAG_PICKER_CTX.selectedMobiles.splice(idx, 1);
  else TAG_PICKER_CTX.selectedMobiles.push(clean);
  renderSelectedTagChips();
  renderTagDirectoryList();
}

function addManualTagMobile() {
  const inp = document.getElementById('manualTagMobile');
  const clean = cleanMobile_(inp?.value);
  if (clean.length !== 10) return showToast('10-digit mobile number likhein');
  if (!TAG_PICKER_CTX.selectedMobiles.includes(clean)) {
    TAG_PICKER_CTX.selectedMobiles.push(clean);
  }
  inp.value = '';
  renderSelectedTagChips();
  renderTagDirectoryList();
}

function confirmTagPicker() {
  const chosen = [...TAG_PICKER_CTX.selectedMobiles];
  const cb = TAG_PICKER_CTX.onSave;
  closeTagPicker();
  if (typeof cb === 'function') cb(chosen);
}

// =========================================================================
// CLOCK, WEATHER (BENGALURU DEFAULT + GPS UNLOCK), PUBLIC LANDING & AUTH
// =========================================================================
function weatherCodeLabel_(code) {
  const c = Number(code);
  if (c === 0) return 'Clear Sky';
  if ([1, 2].includes(c)) return 'Partly Cloudy';
  if (c === 3) return 'Cloudy';
  if ([45, 48].includes(c)) return 'Fog/Mist';
  if ([51, 53, 55, 61, 63, 80].includes(c)) return 'Rain';
  if ([65, 81, 82].includes(c)) return 'Heavy Rain';
  if ([95, 96, 99].includes(c)) return 'Thunderstorm';
  return 'Pleasant';
}

async function fetchWeatherForCoords(lat, lng, cityLabel, isUserGps) {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code&timezone=Asia%2FKolkata`;
    const r = await fetch(url);
    const data = await r.json();
    const cur = data && data.current ? data.current : null;
    const temp = cur && cur.temperature_2m !== undefined ? `${Math.round(cur.temperature_2m)}°C` : '';
    const cond = cur ? weatherCodeLabel_(cur.weather_code) : '';

    const lCity = document.getElementById('loginWeatherCity');
    const lTemp = document.getElementById('loginWeatherTemp');
    const dWea = document.getElementById('dashWeather');

    if (lCity) lCity.textContent = isUserGps ? `📍 ${cityLabel} (Your GPS)` : `📍 ${cityLabel}`;
    if (lTemp) lTemp.textContent = temp ? `${temp} · ${cond}` : 'Live';
    if (dWea) dWea.textContent = `📍 ${cityLabel}${temp ? ` ${temp}` : ''}`;
  } catch (e) {
    const fallback = isUserGps ? `📍 ${cityLabel}` : '📍 Bengaluru (Default)';
    const lCity = document.getElementById('loginWeatherCity');
    const dWea = document.getElementById('dashWeather');
    if (lCity) lCity.textContent = fallback;
    if (dWea) dWea.textContent = fallback;
  }
}

async function reverseGeocodeCity_(lat, lng) {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=10`);
    const j = await r.json();
    const addr = (j && j.address) || {};
    return addr.city || addr.town || addr.county || addr.state_district || addr.state || `${lat.toFixed(2)}, ${lng.toFixed(2)}`;
  } catch (e) {
    return `${lat.toFixed(2)}, ${lng.toFixed(2)}`;
  }
}

async function unlockUserLocation(source) {
  if (!navigator.geolocation) {
    showToast('Is device mein GPS supported nahi hai');
    return;
  }
  showToast('GPS location fetch ho rahi hai...');
  navigator.geolocation.getCurrentPosition(
    async pos => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      const city = await reverseGeocodeCity_(lat, lng);
      STATE.gpsShared = true;

      await fetchWeatherForCoords(lat, lng, city, true);

      const lBtn = document.getElementById('loginGpsBtn');
      const dBtn = document.getElementById('dashGpsBtn');
      const pill = document.getElementById('gpsPill');
      if (lBtn) lBtn.textContent = `✅ GPS Shared: ${city}`;
      if (dBtn) dBtn.textContent = `✅ ${city}`;
      if (pill) { pill.textContent = '📍 GPS Verified'; pill.className = 'pill ok'; }

      if (source === 'login') {
        apiCall({ action: 'logVisitorLocation', lat, lng, city, device: navigator.userAgent });
      } else if (STATE.user) {
        apiCall({ action: 'logGps', mobile: STATE.user.mobile, name: STATE.user.name, role: STATE.user.role, lat, lng });
      }
      showToast(`Location update hui: ${city}`);
    },
    () => {
      showToast('GPS permission nahi mili — Bengaluru default dikh raha hai');
    },
    { enableHighAccuracy: true, timeout: 10000 }
  );
}

function startLiveClock() {
  const update = () => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
    const dateStr = now.toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
    const tEl = document.getElementById('liveClockTime');
    const dEl = document.getElementById('liveClockDate');
    const dashEl = document.getElementById('dashClock');
    if (tEl) tEl.textContent = timeStr + ' IST';
    if (dEl) dEl.textContent = dateStr;
    if (dashEl) dashEl.textContent = timeStr;
  };
  update();
  setInterval(update, 1000);
}

async function loadPublicLanding() {
  const newsEl = document.getElementById('publicNewsList');
  const noticeEl = document.getElementById('loginNoticeStrip');
  const res = await apiCall({ action: 'getPublicLandingData' });
  if (!res.ok) {
    if (newsEl) newsEl.innerHTML = '<p class="muted">Updates abhi load nahi ho paaye. Refresh dabayein.</p>';
    return;
  }

  if (noticeEl) {
    if (res.notices && res.notices.length) {
      noticeEl.style.display = 'block';
      noticeEl.innerHTML = res.notices.map(n => `<span>📢 <b>${n.title}:</b> ${n.message}</span>`).join(' &nbsp;|&nbsp; ');
    } else {
      noticeEl.style.display = 'none';
    }
  }

  if (newsEl) {
    if (res.news && res.news.length) {
      newsEl.innerHTML = res.news.map(item => `
        <div class="news-item">
          <span class="news-tag">${item.category}</span>
          <div class="news-head">${item.headline}</div>
          ${item.summary ? `<div class="news-sum">${item.summary}</div>` : ''}
          ${item.url ? `<a href="${item.url}" target="_blank" rel="noopener noreferrer" class="news-link">Read Official Update →</a>` : ''}
        </div>
      `).join('');
    } else {
      newsEl.innerHTML = '<p class="muted">Abhi koi active health news nahi hai.</p>';
    }
  }
}

async function verifyPublicCertificate() {
  const inp = document.getElementById('verifyCertInput');
  const out = document.getElementById('verifyCertResult');
  const certId = (inp?.value || '').trim();
  if (!certId) return showToast('Certificate ID likhein');

  out.innerHTML = '<small class="muted">Checking certificate...</small>';
  const res = await apiCall({ action: 'verifyCertificate', certId });
  if (!res.ok) {
    out.innerHTML = `<div class="cert-res-bad">${res.error}</div>`;
    return;
  }
  if (res.valid) {
    out.innerHTML = `
      <div class="cert-res-ok">
        <b>✅ Verified Authentic Certificate</b><br>
        <b>ID:</b> ${res.certId} · <b>Name:</b> ${res.name}<br>
        <b>Module:</b> ${res.module} · <b>Score:</b> ${res.score}% (${res.status})
      </div>
    `;
  } else {
    out.innerHTML = `<div class="cert-res-bad">❌ ${res.error || 'Invalid Certificate ID'}</div>`;
  }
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
  STATE.tagDirectory = data.tagDirectory || [];
  localStorage.setItem('UMBRELLA_MASTER_SESSION', JSON.stringify({ user: STATE.user, gps }));
  saveSsoContext_(STATE.user);

  initAppUI(gps.gpsStatus);
}

function initAppUI(gpsStatus) {
  saveSsoContext_(STATE.user);
  document.getElementById('loginView').classList.add('hidden');
  document.getElementById('appView').classList.remove('hidden');
  document.getElementById('userGreeting').textContent = `${STATE.user.name} (${STATE.user.role})`;

  const pill = document.getElementById('gpsPill');
  pill.textContent = gpsStatus === 'Verified' ? '📍 GPS Verified' : '📍 GPS Denied';
  pill.className = 'pill ' + (gpsStatus === 'Verified' ? 'ok' : 'warn');

  if (!STATE.gpsShared) {
    fetchWeatherForCoords(BENGALURU_COORDS.lat, BENGALURU_COORDS.lng, 'Bengaluru', false);
  }

  updateNotifUI();
  if (STATE.notifTimer) clearInterval(STATE.notifTimer);
  STATE.notifTimer = setInterval(pollNotifications, 60000);

  renderTabs();
  const role = STATE.user.role;
  STATE.activeTab = (role === 'ADMIN' || role === 'ASSOCIATE' || role === 'OPERATOR') ? 'analytics' : 'complaints';
  switchTab(STATE.activeTab);
}

async function pollNotifications() {
  if (!STATE.user) return;
  const res = await apiCall({ action: 'getNotifications', mobile: STATE.user.mobile, role: STATE.user.role });
  if (res.ok && res.items) {
    STATE.notifications = res.items;
    updateNotifUI();
  }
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
    `<button type="button" class="tab-btn" id="tab-${t.id}" onclick="switchTab('${t.id}')">${t.label}</button>`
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
  else if (tabId === 'roster') {
    if (typeof loadCalendarHybridTab === 'function') loadCalendarHybridTab();
    else if (typeof loadRosterTab === 'function') loadRosterTab();
  }
}

function renderPortalsTab() {
  const el = document.getElementById('tabContent');
  if (!STATE.portals.length) { el.innerHTML = '<p class="muted">Koi portal assigned nahi hai.</p>'; return; }

  el.innerHTML = `<div class="card-grid">` + STATE.portals.map((p, idx) => {
    const ssoHref = buildPortalSsoUrl(p.url, STATE.user);
    return `
      <div class="portal-card">
        <strong>${p.name}</strong>
        <span class="muted">${p.desc || p.id}</span>
        <div class="cred-row">
          <span>ID: <b>${p.userId || '-'}</b></span>
          <button type="button" class="btn-sm" onclick="copyText('${p.userId}', 'ID')">Copy ID</button>
        </div>
        <div class="cred-row">
          <span>Pass: <b id="pwd-${idx}">••••••</b></span>
          <div>
            <button type="button" class="btn-sm" onclick="togglePwd(${idx}, '${p.password}')">👁</button>
            <button type="button" class="btn-sm" onclick="copyText('${p.password}', 'Password')">Copy Pass</button>
          </div>
        </div>
        <div style="display:flex; gap:6px; margin-top:4px;">
          <button type="button" class="btn-primary" style="flex:1; padding:8px;" onclick="openPortalViewer(${idx})">Open Inside Portal</button>
          <a href="${ssoHref}" target="_blank" rel="noopener noreferrer" class="btn-sm" style="display:flex; align-items:center;">↗</a>
        </div>
      </div>
    `;
  }).join('') + `</div>`;
}

function togglePwd(idx, realPwd) {
  const el = document.getElementById('pwd-' + idx);
  el.textContent = el.textContent.includes('•') ? (realPwd || '-') : '••••••';
}

function openPortalViewer(idx) {
  const p = STATE.portals[idx];
  if (!p) return;
  const u = STATE.user || {};
  saveSsoContext_(u);

  const ssoUrl = buildPortalSsoUrl(p.url, u);
  STATE.viewerPortal = p;
  document.getElementById('viewerTitle').textContent = p.name;

  const frame = document.getElementById('viewerFrame');
  frame.onload = () => {
    postSsoToFrame(frame, p, u);
    setTimeout(() => postSsoToFrame(frame, p, u), 400);
  };
  frame.src = ssoUrl;

  const ext = document.getElementById('viewerExtLink');
  if (ext) ext.href = ssoUrl;
  document.getElementById('portalViewer').classList.remove('hidden');
}

function closePortalViewer() {
  document.getElementById('portalViewer').classList.add('hidden');
  document.getElementById('viewerFrame').src = '';
}
function reloadViewer() {
  const f = document.getElementById('viewerFrame');
  const p = STATE.viewerPortal;
  const nextUrl = p ? buildPortalSsoUrl(p.url, STATE.user) : f.src;
  f.onload = () => postSsoToFrame(f, p, STATE.user);
  f.src = nextUrl;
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
function refreshAllData() { switchTab(STATE.activeTab); pollNotifications(); showToast('Refreshed'); }
function logoutUser() {
  localStorage.removeItem('UMBRELLA_MASTER_SESSION');
  localStorage.removeItem('umb_sso_mobile');
  localStorage.removeItem('userMobile');
  localStorage.removeItem('umb_sso_role');
  localStorage.removeItem('umb_sso_admin');
  location.reload();
}

window.onload = async () => {
  startLiveClock();
  fetchWeatherForCoords(BENGALURU_COORDS.lat, BENGALURU_COORDS.lng, 'Bengaluru', false);
  loadPublicLanding();

  const saved = localStorage.getItem('UMBRELLA_MASTER_SESSION');
  if (!saved) return;
  try {
    const parsed = JSON.parse(saved);
    STATE.user = parsed.user;
    saveSsoContext_(STATE.user);
    const init = await apiCall({ action: 'getDashboardInit', mobile: STATE.user.mobile, role: STATE.user.role });
    if (init.ok) {
      STATE.portals = init.portals || [];
      STATE.notifications = init.notifications || [];
      STATE.tagDirectory = init.tagDirectory || [];
      initAppUI(parsed.gps ? parsed.gps.gpsStatus : 'Denied');
    }
  } catch (e) {}
};
