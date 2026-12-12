const API_URL = localStorage.getItem('UMB_API_URL') || 'https://script.google.com/macros/s/AKfycbyJrAzjtgs9bqEK5xn9G48Pap6jjpZjb3yBcwdKxv8ngjYsvCt4hk_gwWlIY2Mv3dMx/exec';

const BENGALURU_COORDS = { lat: 12.9716, lng: 77.5946, label: 'Bengaluru (Default)' };

let STATE = {
  user: null,
  portals: [],
  activeTab: 'analytics',
  notifTimer: null,
  gpsShared: false,
  currentCity: 'Bengaluru',
  currentWeatherText: ''
};

async function apiCall(payload) {
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    return await res.json();
  } catch (err) {
    return { ok: false, error: 'Network/Server error: ' + err.message };
  }
}

function showToast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2800);
}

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
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code,wind_speed_10m&timezone=Asia%2FKolkata`;
    const r = await fetch(url);
    const data = await r.json();
    const cur = data && data.current ? data.current : null;
    const temp = cur && cur.temperature_2m !== undefined ? `${Math.round(cur.temperature_2m)}°C` : '';
    const cond = cur ? weatherCodeLabel_(cur.weather_code) : '';
    const summary = `${cityLabel}${temp ? ` · ${temp}` : ''}${cond ? ` (${cond})` : ''}`;

    STATE.currentCity = cityLabel;
    STATE.currentWeatherText = summary;

    const lCity = document.getElementById('loginWeatherCity');
    const lTemp = document.getElementById('loginWeatherTemp');
    const dWea = document.getElementById('dashWeather');

    if (lCity) lCity.textContent = isUserGps ? `📍 ${cityLabel} (Your GPS)` : `📍 ${cityLabel}`;
    if (lTemp) lTemp.textContent = temp ? `${temp} · ${cond}` : 'Live';
    if (dWea) dWea.textContent = `📍 ${cityLabel}${temp ? ` ${temp}` : ''}`;

    return { temp, cond, summary };
  } catch (e) {
    const fallback = isUserGps ? `📍 ${cityLabel} (GPS Active)` : '📍 Bengaluru (Default)';
    const lCity = document.getElementById('loginWeatherCity');
    const dWea = document.getElementById('dashWeather');
    if (lCity) lCity.textContent = fallback;
    if (dWea) dWea.textContent = fallback;
    return { temp: '', cond: '', summary: cityLabel };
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
      if (lBtn) lBtn.textContent = `✅ GPS Shared: ${city}`;
      if (dBtn) dBtn.textContent = `✅ ${city}`;

      if (source === 'login') {
        apiCall({
          action: 'logVisitorLocation',
          lat,
          lng,
          city,
          device: navigator.userAgent,
          source: 'Login_Page'
        });
      } else if (STATE.user) {
        apiCall({
          action: 'logGps',
          mobile: STATE.user.mobile,
          name: STATE.user.name,
          lat,
          lng,
          city,
          note: 'User Shared Live GPS'
        });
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
      noticeEl.innerHTML = res.notices
        .map(n => `<span>📢 <b>${n.title}:</b> ${n.message}</span>`)
        .join(' &nbsp;|&nbsp; ');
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

async function handleLogin() {
  const mobile = document.getElementById('loginMobile').value.trim();
  const password = document.getElementById('loginPass').value.trim();
  const errEl = document.getElementById('loginErr');
  const btn = document.getElementById('loginBtn');
  errEl.textContent = '';

  if (!mobile || !password) {
    errEl.textContent = 'Mobile aur Password dono bharein.';
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Logging in...';
  const res = await apiCall({ action: 'login', mobile, password });
  btn.disabled = false;
  btn.textContent = 'Login to Master Portal';

  if (!res.ok) {
    errEl.textContent = res.error || 'Login failed';
    return;
  }

  STATE.user = res.user;
  STATE.portals = res.portals || [];
  localStorage.setItem('UMB_SESSION', JSON.stringify({ user: STATE.user, portals: STATE.portals }));
  enterApp();
}

function enterApp() {
  document.getElementById('loginView').style.display = 'none';
  document.getElementById('appView').style.display = 'block';
  document.getElementById('userBadge').textContent = `${STATE.user.name} (${STATE.user.role})`;

  if (!STATE.gpsShared) {
    fetchWeatherForCoords(BENGALURU_COORDS.lat, BENGALURU_COORDS.lng, 'Bengaluru', false);
  }

  loadNotifications();
  if (STATE.notifTimer) clearInterval(STATE.notifTimer);
  STATE.notifTimer = setInterval(loadNotifications, 60000);

  switchTab('analytics', document.querySelector('.tab-btn[data-tab="analytics"]'));
}

function logoutUser() {
  localStorage.removeItem('UMB_SESSION');
  if (STATE.notifTimer) clearInterval(STATE.notifTimer);
  STATE.user = null;
  document.getElementById('appView').style.display = 'none';
  document.getElementById('loginView').style.display = 'block';
  loadPublicLanding();
}

async function loadNotifications() {
  if (!STATE.user) return;
  const res = await apiCall({ action: 'getNotifications', mobile: STATE.user.mobile, role: STATE.user.role });
  if (!res.ok) return;

  const badge = document.getElementById('notifCount');
  if (badge) badge.textContent = res.unreadCount || 0;

  const list = document.getElementById('notifList');
  if (list) {
    list.innerHTML = (res.items || []).map(n => `
      <div class="notif-item ${n.read ? '' : 'unread'}">
        <div style="display:flex; justify-content:space-between; gap:6px;">
          <b>${n.subject}</b>
          <small class="muted">${n.time}</small>
        </div>
        <div style="font-size:13px; margin-top:2px;">${n.message}</div>
      </div>
    `).join('') || '<p class="muted">Koi naya notification nahi hai.</p>';
  }
}

function toggleNotifDrawer() {
  const d = document.getElementById('notifDrawer');
  if (!d) return;
  d.style.display = d.style.display === 'none' ? 'block' : 'none';
}

async function markAllNotifsRead() {
  if (!STATE.user) return;
  await apiCall({ action: 'markNotificationRead', mobile: STATE.user.mobile });
  loadNotifications();
}

function switchTab(tab, btnEl) {
  STATE.activeTab = tab;
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');

  if (tab === 'analytics' && typeof loadAnalyticsTab === 'function') loadAnalyticsTab();
  else if (tab === 'complaints' && typeof loadComplaintsTab === 'function') loadComplaintsTab();
  else if (tab === 'portals') loadPortalsTab();
  else if (tab === 'training' && typeof loadTrainingTab === 'function') loadTrainingTab();
  else if (tab === 'roster' && typeof loadRosterTab === 'function') loadRosterTab();
}

function refreshCurrentTab() {
  switchTab(STATE.activeTab, document.querySelector(`.tab-btn[data-tab="${STATE.activeTab}"]`));
  loadNotifications();
}

function loadPortalsTab() {
  const el = document.getElementById('tabContent');
  el.innerHTML = `
    <div class="kpi-grid">
      ${(STATE.portals || []).map(p => `
        <a href="${p.url}" target="_blank" rel="noopener noreferrer" class="kpi-card" style="text-decoration:none; color:inherit;">
          <div style="font-weight:700; color:#b91c1c; font-size:15px;">${p.name} ↗</div>
          <div class="muted" style="font-size:12px; margin-top:4px;">${p.desc || p.url}</div>
        </a>
      `).join('') || '<p class="muted">Koi portal assigned nahi hai.</p>'}
    </div>
  `;
}

window.addEventListener('DOMContentLoaded', () => {
  startLiveClock();
  fetchWeatherForCoords(BENGALURU_COORDS.lat, BENGALURU_COORDS.lng, 'Bengaluru', false);
  loadPublicLanding();

  const saved = localStorage.getItem('UMB_SESSION');
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (parsed.user) {
        STATE.user = parsed.user;
        STATE.portals = parsed.portals || [];
        enterApp();
      }
    } catch (e) {}
  }
});
