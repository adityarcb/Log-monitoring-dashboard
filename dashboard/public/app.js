/**
 * LogPulse Dashboard — Client-side Application
 * Polling-based live updates every 2 seconds
 */

const API_BASE = '';
const POLL_INTERVAL = 2000;
let pollTimer = null;
let lastLogCount = 0;

// ============ INITIALIZATION ============
document.addEventListener('DOMContentLoaded', () => {
  updateClock();
  setInterval(updateClock, 1000);

  loadServices();
  fetchAll();
  startPolling();

  // Event listeners
  document.getElementById('levelFilter').addEventListener('change', fetchLogs);
  document.getElementById('serviceFilter').addEventListener('change', fetchLogs);
  document.getElementById('searchFilter').addEventListener('input', debounce(fetchLogs, 400));
  document.getElementById('clearFilters').addEventListener('click', clearFilters);
  document.getElementById('autoRefresh').addEventListener('change', (e) => {
    if (e.target.checked) startPolling();
    else stopPolling();
  });
});

// ============ POLLING ============
function startPolling() {
  stopPolling();
  pollTimer = setInterval(fetchAll, POLL_INTERVAL);
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

function fetchAll() {
  fetchLogs();
  fetchAlerts();
  fetchStats();
  fetchErrorRate();
}

// ============ CLOCK ============
function updateClock() {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  const s = String(now.getSeconds()).padStart(2, '0');
  document.getElementById('headerClock').textContent = `${h}:${m}:${s}`;
}

// ============ FETCH LOGS ============
async function fetchLogs() {
  try {
    const level = document.getElementById('levelFilter').value;
    const service = document.getElementById('serviceFilter').value;
    const search = document.getElementById('searchFilter').value;

    const params = new URLSearchParams();
    if (level !== 'all') params.set('level', level);
    if (service !== 'all') params.set('service', service);
    if (search) params.set('search', search);
    params.set('limit', '100');

    const res = await fetch(`${API_BASE}/api/logs?${params}`);
    if (!res.ok) throw new Error('Failed to fetch logs');
    const logs = await res.json();

    renderLogs(logs);
    updateConnectionStatus(true);
  } catch (err) {
    console.error('Error fetching logs:', err);
    updateConnectionStatus(false);
  }
}

function renderLogs(logs) {
  const tbody = document.getElementById('logBody');
  const countEl = document.getElementById('logCount');

  if (logs.length === 0) {
    tbody.innerHTML = '<tr class="log-empty"><td colspan="4">No logs matching filters</td></tr>';
    countEl.textContent = '0 entries';
    return;
  }

  countEl.textContent = `${logs.length} entries`;

  const rows = logs.map(log => {
    const ts = formatTimestamp(log.timestamp || log.receivedAt);
    const level = log.level || 'UNKNOWN';
    const service = log.serviceName || 'unknown';
    const message = escapeHtml(log.message || '');

    return `<tr class="row-${level}">
      <td class="col-time">${ts}</td>
      <td class="col-level"><span class="level-badge level-${level}">${level}</span></td>
      <td class="col-service"><span class="service-name">${escapeHtml(service)}</span></td>
      <td class="col-message">${message}</td>
    </tr>`;
  }).join('');

  // Only update DOM if content has changed
  const newCount = logs.length;
  if (newCount !== lastLogCount || tbody.innerHTML !== rows) {
    tbody.innerHTML = rows;
    lastLogCount = newCount;
  }
}

// ============ FETCH ALERTS ============
async function fetchAlerts() {
  try {
    const res = await fetch(`${API_BASE}/api/alerts?limit=20`);
    if (!res.ok) throw new Error('Failed to fetch alerts');
    const alerts = await res.json();
    renderAlerts(alerts);
  } catch (err) {
    console.error('Error fetching alerts:', err);
  }
}

function renderAlerts(alerts) {
  const list = document.getElementById('alertsList');
  const badge = document.getElementById('alertBadge');

  badge.textContent = alerts.length;

  if (alerts.length === 0) {
    list.innerHTML = '<div class="alert-empty">No alerts yet</div>';
    return;
  }

  list.innerHTML = alerts.map(alert => {
    const isCritical = alert.level === 'CRITICAL';
    const levelClass = isCritical ? 'critical-level' : 'error-level';
    const itemClass = isCritical ? 'alert-item critical' : 'alert-item';

    return `<div class="${itemClass}">
      <div class="alert-level ${levelClass}">${isCritical ? '🔴' : '🟠'} ${alert.level}</div>
      <div class="alert-service">${escapeHtml(alert.serviceName || 'unknown')}</div>
      <div class="alert-message">${escapeHtml(alert.message || '')}</div>
      <div class="alert-time">${formatTimestamp(alert.alertedAt || alert.timestamp)}</div>
    </div>`;
  }).join('');
}

// ============ FETCH STATS ============
async function fetchStats() {
  try {
    const res = await fetch(`${API_BASE}/api/stats`);
    if (!res.ok) throw new Error('Failed to fetch stats');
    const stats = await res.json();

    animateValue('totalLogs', stats.total || 0);
    animateValue('totalErrors', (stats.byLevel?.ERROR || 0));
    animateValue('totalCritical', (stats.byLevel?.CRITICAL || 0));
    animateValue('totalAlerts', stats.alerts || 0);
  } catch (err) {
    console.error('Error fetching stats:', err);
  }
}

// ============ ERROR RATE CHART ============
async function fetchErrorRate() {
  try {
    const res = await fetch(`${API_BASE}/api/error-rate`);
    if (!res.ok) throw new Error('Failed to fetch error rate');
    const data = await res.json();
    drawErrorChart(data);
  } catch (err) {
    console.error('Error fetching error rate:', err);
  }
}

function drawErrorChart(data) {
  const canvas = document.getElementById('errorChart');
  const ctx = canvas.getContext('2d');

  // Handle high-DPI screens
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.parentElement.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = 220 * dpr;
  canvas.style.width = rect.width + 'px';
  canvas.style.height = '220px';
  ctx.scale(dpr, dpr);

  const W = rect.width;
  const H = 220;
  const padTop = 20;
  const padBottom = 35;
  const padLeft = 40;
  const padRight = 15;
  const chartW = W - padLeft - padRight;
  const chartH = H - padTop - padBottom;

  // Clear
  ctx.clearRect(0, 0, W, H);

  if (!data || data.length === 0) {
    ctx.fillStyle = '#556080';
    ctx.font = '13px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('No error data available', W / 2, H / 2);
    return;
  }

  const maxCount = Math.max(...data.map(d => d.count), 1);
  const barWidth = Math.max(2, (chartW / data.length) - 2);

  // Grid lines
  ctx.strokeStyle = '#1a2440';
  ctx.lineWidth = 1;
  const gridLines = 5;
  for (let i = 0; i <= gridLines; i++) {
    const y = padTop + (chartH / gridLines) * i;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(W - padRight, y);
    ctx.stroke();

    // Y-axis labels
    const val = Math.round(maxCount - (maxCount / gridLines) * i);
    ctx.fillStyle = '#556080';
    ctx.font = '10px JetBrains Mono, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(val.toString(), padLeft - 8, y + 4);
  }

  // Draw bars with gradient
  data.forEach((d, i) => {
    const x = padLeft + (i * (chartW / data.length)) + 1;
    const barH = (d.count / maxCount) * chartH;
    const y = padTop + chartH - barH;

    // Bar gradient
    const grad = ctx.createLinearGradient(x, y, x, padTop + chartH);
    if (d.count > 0) {
      grad.addColorStop(0, '#ff3366');
      grad.addColorStop(1, '#ff336633');
    } else {
      grad.addColorStop(0, '#1a244066');
      grad.addColorStop(1, '#1a244022');
    }

    ctx.fillStyle = grad;
    ctx.beginPath();
    const radius = Math.min(3, barWidth / 2);
    roundedRect(ctx, x, y, barWidth, barH, radius);
    ctx.fill();

    // Glow for non-zero bars
    if (d.count > 0) {
      ctx.shadowColor = '#ff336655';
      ctx.shadowBlur = 8;
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // X-axis labels (every 10 minutes)
    if (i % 10 === 0) {
      ctx.fillStyle = '#556080';
      ctx.font = '9px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(d.label, x + barWidth / 2, H - 8);
    }
  });
}

function roundedRect(ctx, x, y, w, h, r) {
  if (h < 1) { ctx.rect(x, y, w, h); return; }
  r = Math.min(r, h / 2, w / 2);
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
}

// ============ SERVICES LIST ============
async function loadServices() {
  try {
    const res = await fetch(`${API_BASE}/api/services`);
    if (!res.ok) return;
    const services = await res.json();

    const select = document.getElementById('serviceFilter');
    services.forEach(s => {
      if (s && s !== 'unknown') {
        const opt = document.createElement('option');
        opt.value = s;
        opt.textContent = s;
        select.appendChild(opt);
      }
    });
  } catch (err) {
    console.error('Error loading services:', err);
  }
}

// ============ UTILITIES ============
function clearFilters() {
  document.getElementById('levelFilter').value = 'all';
  document.getElementById('serviceFilter').value = 'all';
  document.getElementById('searchFilter').value = '';
  fetchLogs();
}

function formatTimestamp(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  if (isNaN(d.getTime())) return ts;
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function animateValue(elementId, target) {
  const el = document.getElementById(elementId);
  const current = parseInt(el.textContent) || 0;
  if (current === target) return;

  const diff = target - current;
  const steps = Math.min(Math.abs(diff), 20);
  const stepSize = diff / steps;
  let step = 0;

  const anim = setInterval(() => {
    step++;
    if (step >= steps) {
      el.textContent = target.toLocaleString();
      clearInterval(anim);
    } else {
      el.textContent = Math.round(current + stepSize * step).toLocaleString();
    }
  }, 30);
}

function updateConnectionStatus(connected) {
  const dot = document.querySelector('.status-dot');
  const text = document.querySelector('.status-text');
  if (connected) {
    dot.classList.remove('disconnected');
    text.textContent = 'Connected';
  } else {
    dot.classList.add('disconnected');
    text.textContent = 'Disconnected';
  }
}

function debounce(fn, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

// Redraw chart on resize
window.addEventListener('resize', debounce(fetchErrorRate, 300));
