/* GPU Manager Frontend - app.js */
const API = 'http://localhost:7878';
let refreshInterval = 2000;
let refreshTimer = null;
let chart = null;
let historyData = {};   // { gpuIdx: { gpu: [], mem: [], temp: [], labels: [] } }
let pendingKill = null;

// ── Init ──────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initChart();
  fetchAll();
  startRefresh();

  document.getElementById('refreshProcs').onclick = fetchProcesses;
  document.getElementById('settingsBtn').onclick = () => openModal('settingsModal');
  document.getElementById('cancelKill').onclick = () => closeModal('killModal');
  document.getElementById('cancelSettings').onclick = () => closeModal('settingsModal');
  document.getElementById('confirmKill').onclick = doKill;
  document.getElementById('saveSettings').onclick = saveSettings;
  document.getElementById('refreshSlider').oninput = e => {
    document.getElementById('refreshVal').textContent = e.target.value + 's';
  };
  document.getElementById('historyGpuSelect').onchange = updateChartForSelected;

  document.querySelectorAll('.modal-overlay').forEach(m => {
    m.onclick = e => { if (e.target === m) closeModal(m.id); };
  });
});

function startRefresh() {
  if (refreshTimer) clearInterval(refreshTimer);
  refreshTimer = setInterval(fetchAll, refreshInterval);
}

async function fetchAll() {
  await Promise.all([fetchGPUs(), fetchProcesses()]);
}

// ── Fetch GPU data ────────────────────────────────────────────────────
async function fetchGPUs() {
  try {
    const res = await fetch(`${API}/api/gpus`);
    if (!res.ok) throw new Error();
    const data = await res.json();
    renderGPUs(data.gpus || []);
    renderOverview(data.gpus || []);
    renderSystemInfo(data);
    updateHistory(data.gpus || []);
    setConnected(true);
  } catch {
    setConnected(false);
    if (document.getElementById('gpuGrid').querySelector('.loading-card')) return;
  }
}

async function fetchProcesses() {
  try {
    const res = await fetch(`${API}/api/processes`);
    if (!res.ok) throw new Error();
    const data = await res.json();
    renderProcesses(data.processes || []);
  } catch {
    document.getElementById('procTbody').innerHTML = `<tr><td colspan="6" class="empty-row">Süreç bilgisi alınamadı</td></tr>`;
  }
}

// ── Render Overview ───────────────────────────────────────────────────
function renderOverview(gpus) {
  document.getElementById('totalGPUs').textContent = gpus.length;
  if (!gpus.length) return;
  const maxTemp = Math.max(...gpus.map(g => g.temperature ?? 0));
  const totalPow = gpus.reduce((a, g) => a + (g.power_draw ?? 0), 0);
  const usedVram = gpus.reduce((a, g) => a + (g.memory_used ?? 0), 0);
  const totalVram = gpus.reduce((a, g) => a + (g.memory_total ?? 0), 0);

  document.getElementById('maxTemp').textContent = maxTemp + '°C';
  document.getElementById('totalPower').textContent = totalPow.toFixed(0) + ' W';
  document.getElementById('totalVram').textContent = fmt(usedVram) + ' / ' + fmt(totalVram);

  const col = maxTemp >= 85 ? 'color-red' : maxTemp >= 70 ? 'color-yellow' : 'color-green';
  const el = document.getElementById('maxTemp');
  el.className = 'stat-value ' + col;
}

// ── Render GPU Cards ──────────────────────────────────────────────────
function renderGPUs(gpus) {
  const grid = document.getElementById('gpuGrid');
  document.getElementById('gpuCount').textContent = gpus.length + ' GPU';

  // Update select options
  const sel = document.getElementById('historyGpuSelect');
  const prev = sel.value;
  sel.innerHTML = gpus.map((g, i) => `<option value="${i}">GPU ${i}: ${g.name?.split(' ').slice(-2).join(' ')}</option>`).join('');
  if (prev < gpus.length) sel.value = prev;

  if (!gpus.length) {
    grid.innerHTML = '<div class="loading-card"><p>⚠ Hiç GPU bulunamadı</p></div>';
    return;
  }

  grid.innerHTML = gpus.map((g, i) => buildGPUCard(g, i)).join('');
}

function buildGPUCard(g, i) {
  const gpuPct    = g.utilization_gpu ?? 0;
  const memPct    = g.memory_total ? Math.round(g.memory_used / g.memory_total * 100) : 0;
  const temp      = g.temperature ?? 0;
  const tempPct   = Math.round(temp / 105 * 100);
  const powPct    = g.power_limit ? Math.round(g.power_draw / g.power_limit * 100) : 0;
  const tempClass = temp >= 85 ? 'hot' : 'temp';
  const tempColor = temp >= 85 ? 'color-red' : temp >= 70 ? 'color-yellow' : 'color-green';

  return `
  <div class="gpu-card">
    <div class="gpu-card-header">
      <div>
        <div class="gpu-index">GPU ${i}</div>
        <div class="gpu-name" style="margin-top:8px">${g.name ?? 'Bilinmiyor'}</div>
      </div>
    </div>
    <div class="metrics-grid">
      <div class="metric">
        <div class="metric-label"><span>GPU Kullanımı</span><span class="metric-val">${gpuPct}%</span></div>
        <div class="bar-track"><div class="bar-fill bar-gpu" style="width:${gpuPct}%"></div></div>
      </div>
      <div class="metric">
        <div class="metric-label"><span>VRAM</span><span class="metric-val">${fmt(g.memory_used??0)} / ${fmt(g.memory_total??0)}</span></div>
        <div class="bar-track"><div class="bar-fill bar-mem" style="width:${memPct}%"></div></div>
      </div>
      <div class="metric">
        <div class="metric-label"><span>Sıcaklık</span><span class="metric-val ${tempColor}">${temp}°C</span></div>
        <div class="bar-track"><div class="bar-fill bar-${tempClass}" style="width:${tempPct}%"></div></div>
      </div>
      <div class="metric">
        <div class="metric-label"><span>Güç Tüketimi</span><span class="metric-val">${(g.power_draw??0).toFixed(0)}W / ${(g.power_limit??0).toFixed(0)}W</span></div>
        <div class="bar-track"><div class="bar-fill bar-power" style="width:${powPct}%"></div></div>
      </div>
    </div>
    <div class="gpu-info-row">
      <span class="info-chip">PCIe Gen ${g.pcie_gen ?? '—'}</span>
      <span class="info-chip">SM: ${g.clocks_sm ?? '—'} MHz</span>
      <span class="info-chip">Bellek: ${g.clocks_mem ?? '—'} MHz</span>
      <span class="info-chip">UUID: ${(g.uuid ?? '').slice(-8)}</span>
    </div>
    <div class="fan-control-row">
      <div style="font-size:0.8rem; color:#7a8399; margin-bottom: 6px;">Fan Kontrolü: <span id="fanLabel_${i}" style="color:#e8eaf0">${g.fan_speed != null ? g.fan_speed + '%' : '—'}</span></div>
      <div style="display: flex; gap: 8px; align-items: center;">
        <button class="btn-sm" onclick="setFanMode(${i}, 'auto')">Auto</button>
        <input type="range" min="0" max="100" value="${g.fan_speed ?? 50}" 
               style="flex: 1; accent-color: #6c63ff; cursor: pointer;"
               oninput="document.getElementById('fanLabel_${i}').textContent = this.value + '%'"
               onchange="setFanMode(${i}, 'manual', this.value)" />
      </div>
    </div>
  </div>`;
}

async function setFanMode(gpuIdx, mode, speed = null) {
  try {
    await fetch(`${API}/api/gpu/${gpuIdx}/fan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode, speed })
    });
    // Immediately fetch new details to reflect changes
    setTimeout(fetchAll, 1000);
  } catch (e) {
    console.error("Fan kontrol hatası:", e);
  }
}


// ── Render Processes ──────────────────────────────────────────────────
function renderProcesses(procs) {
  const tbody = document.getElementById('procTbody');
  if (!procs.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-row">Aktif GPU süreci yok</td></tr>';
    return;
  }
  tbody.innerHTML = procs.map(p => `
    <tr>
      <td><span class="info-chip">GPU ${p.gpu_index ?? '?'}</span></td>
      <td><span class="pid-badge">${p.pid}</span></td>
      <td>${escHtml(p.name ?? '—')}</td>
      <td>${escHtml(p.username ?? '—')}</td>
      <td class="mono">${fmt(p.used_memory ?? 0)}</td>
      <td><button class="kill-btn" onclick="askKill(${p.pid}, '${escHtml(p.name ?? '')}')">⛔ Sonlandır</button></td>
    </tr>`).join('');
}

// ── Render System Info ────────────────────────────────────────────────
function renderSystemInfo(data) {
  const grid = document.getElementById('infoGrid');
  const driver = data.driver_version ?? '—';
  const cuda   = data.cuda_version ?? '—';
  const gpus   = data.gpus ?? [];

  let html = `
  <div class="info-card">
    <h4>🖥 Sürücü & CUDA</h4>
    <div class="info-row"><span class="label">NVIDIA Sürücü</span><span class="val">${driver}</span></div>
    <div class="info-row"><span class="label">CUDA Sürümü</span><span class="val">${cuda}</span></div>
    <div class="info-row"><span class="label">GPU Sayısı</span><span class="val">${gpus.length}</span></div>
  </div>`;

  gpus.forEach((g, i) => {
    html += `
    <div class="info-card">
      <h4>GPU ${i} — ${g.name?.split(' ').slice(-3).join(' ') ?? '?'}</h4>
      <div class="info-row"><span class="label">Toplam VRAM</span><span class="val">${fmt(g.memory_total??0)}</span></div>
      <div class="info-row"><span class="label">Boş VRAM</span><span class="val">${fmt(g.memory_free??0)}</span></div>
      <div class="info-row"><span class="label">Güç Limiti</span><span class="val">${(g.power_limit??0).toFixed(0)} W</span></div>
      <div class="info-row"><span class="label">UUID</span><span class="val" style="font-size:0.65rem">${(g.uuid??'').slice(0,24)}…</span></div>
    </div>`;
  });

  grid.innerHTML = html;
}

// ── Performance History & Chart ───────────────────────────────────────
const MAX_HISTORY = 60;

function updateHistory(gpus) {
  const now = new Date().toLocaleTimeString('tr-TR', { hour12: false });
  gpus.forEach((g, i) => {
    if (!historyData[i]) historyData[i] = { gpu: [], mem: [], temp: [], labels: [] };
    const h = historyData[i];
    h.gpu.push(g.utilization_gpu ?? 0);
    h.mem.push(g.memory_total ? Math.round(g.memory_used / g.memory_total * 100) : 0);
    h.temp.push(g.temperature ?? 0);
    h.labels.push(now);
    if (h.gpu.length > MAX_HISTORY) { h.gpu.shift(); h.mem.shift(); h.temp.shift(); h.labels.shift(); }
  });
  updateChartForSelected();
}

function updateChartForSelected() {
  const idx = parseInt(document.getElementById('historyGpuSelect').value) || 0;
  const h = historyData[idx];
  if (!chart || !h) return;
  chart.data.labels = h.labels;
  chart.data.datasets[0].data = h.gpu;
  chart.data.datasets[1].data = h.mem;
  chart.data.datasets[2].data = h.temp;
  chart.update('none');
}

function initChart() {
  const ctx = document.getElementById('perfChart').getContext('2d');
  chart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: [],
      datasets: [
        { label: 'GPU %', data: [], borderColor: '#6c63ff', backgroundColor: 'rgba(108,99,255,0.08)', tension: 0.4, fill: true, borderWidth: 2, pointRadius: 0 },
        { label: 'VRAM %', data: [], borderColor: '#4da6ff', backgroundColor: 'rgba(77,166,255,0.06)', tension: 0.4, fill: true, borderWidth: 2, pointRadius: 0 },
        { label: 'Sıcaklık °C', data: [], borderColor: '#ffd166', backgroundColor: 'rgba(255,209,102,0.04)', tension: 0.4, fill: false, borderWidth: 2, pointRadius: 0 }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: true,
      animation: false,
      interaction: { intersect: false, mode: 'index' },
      plugins: {
        legend: { labels: { color: '#7a8399', font: { family: 'Inter', size: 11 }, boxWidth: 12, padding: 16 } },
        tooltip: { backgroundColor: '#121827', borderColor: 'rgba(255,255,255,0.08)', borderWidth: 1, titleColor: '#e8eaf0', bodyColor: '#7a8399' }
      },
      scales: {
        x: { ticks: { color: '#7a8399', maxTicksLimit: 8, font: { family: 'JetBrains Mono', size: 10 } }, grid: { color: 'rgba(255,255,255,0.04)' } },
        y: { min: 0, max: 100, ticks: { color: '#7a8399', font: { family: 'JetBrains Mono', size: 10 }, callback: v => v + '%' }, grid: { color: 'rgba(255,255,255,0.04)' } }
      }
    }
  });
}

// ── Kill process ──────────────────────────────────────────────────────
function askKill(pid, name) {
  pendingKill = pid;
  document.getElementById('killPid').textContent = pid + ' (' + name + ')';
  openModal('killModal');
}

async function doKill() {
  if (!pendingKill) return;
  closeModal('killModal');
  try {
    await fetch(`${API}/api/kill/${pendingKill}`, { method: 'POST' });
  } catch {}
  pendingKill = null;
  setTimeout(fetchProcesses, 800);
}

// ── Settings ──────────────────────────────────────────────────────────
function saveSettings() {
  refreshInterval = parseInt(document.getElementById('refreshSlider').value) * 1000;
  document.getElementById('updateRate').textContent = refreshInterval / 1000 + 's';
  startRefresh();
  closeModal('settingsModal');
}

// ── Helpers ───────────────────────────────────────────────────────────
function fmt(mb) {
  if (mb >= 1024) return (mb / 1024).toFixed(1) + ' GB';
  return mb + ' MB';
}

function escHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function openModal(id)  { document.getElementById(id).classList.add('active'); }
function closeModal(id) { document.getElementById(id).classList.remove('active'); }

function setConnected(ok) {
  const el = document.getElementById('connectionStatus');
  const dot = el.querySelector('.pulse-dot');
  if (ok) {
    el.style.borderColor = 'rgba(0,212,170,0.3)';
    el.style.color = 'var(--green)';
    el.querySelector('span:last-child').textContent = 'Bağlı';
    dot.style.background = 'var(--green)';
  } else {
    el.style.borderColor = 'rgba(255,107,107,0.3)';
    el.style.color = 'var(--red)';
    el.querySelector('span:last-child').textContent = 'Bağlantı Yok';
    dot.style.background = 'var(--red)';
  }
}
