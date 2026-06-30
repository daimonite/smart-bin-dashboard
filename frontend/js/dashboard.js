applyUserChrome();

const binGrid = document.getElementById('binGrid');
const routeBox = document.getElementById('routeBox');

function statusFor(fill, threshold) {
  if (fill === null || fill === undefined) return { cls: 'ok', label: 'No data' };
  if (fill >= threshold) return { cls: 'alert', label: 'Collect now' };
  if (fill >= threshold - 20) return { cls: 'warn', label: 'Filling up' };
  return { cls: 'ok', label: 'Normal' };
}

function gaugeSvg(pct, color) {
  const r = 26, c = 2 * Math.PI * r;
  const offset = c - (pct / 100) * c;
  return `
    <div class="gauge">
      <svg width="64" height="64" viewBox="0 0 64 64">
        <circle cx="32" cy="32" r="${r}" fill="none" stroke="#e9e5d8" stroke-width="7"/>
        <circle cx="32" cy="32" r="${r}" fill="none" stroke="${color}" stroke-width="7"
          stroke-dasharray="${c}" stroke-dashoffset="${offset}" stroke-linecap="round"/>
      </svg>
      <div class="pct">${pct ?? '–'}%</div>
    </div>`;
}

function colorFor(cls) {
  return cls === 'alert' ? '#b8462f' : cls === 'warn' ? '#c98a2c' : '#2f6b4f';
}

function timeAgo(iso) {
  if (!iso) return 'never';
  const diffMin = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return `${diffMin} min ago`;
  return `${Math.round(diffMin / 60)} hr ago`;
}

function renderBins(bins) {
  if (bins.length === 0) {
    binGrid.innerHTML = '<div class="empty-state">No bins registered yet. Add one from the Admin page.</div>';
    return;
  }

  let ok = 0, warn = 0, alert = 0;

  binGrid.innerHTML = bins.map(bin => {
    const st = statusFor(bin.fill_level, bin.alert_threshold);
    if (st.cls === 'ok') ok++; else if (st.cls === 'warn') warn++; else alert++;
    return `
      <div class="bin-card" data-bin-id="${bin.id}">
        <div class="bin-head">
          <div>
            <div class="bin-name">${bin.bin_name}</div>
            <div class="bin-loc">${bin.location || ''}</div>
          </div>
          <span class="badge ${st.cls}">${st.label}</span>
        </div>
        <div class="gauge-wrap">
          ${gaugeSvg(bin.fill_level, colorFor(st.cls))}
          <div class="bin-meta">
            Sensor: ${bin.sensor_id}<br>
            Updated: ${timeAgo(bin.recorded_at)}<br>
            Threshold: ${bin.alert_threshold}%
          </div>
        </div>
      </div>`;
  }).join('');

  document.getElementById('statTotal').textContent = bins.length;
  document.getElementById('statOk').textContent = ok;
  document.getElementById('statWarn').textContent = warn;
  document.getElementById('statAlert').textContent = alert;
}

async function loadBins() {
  try {
    const res = await apiFetch('/api/sensors/bins/latest');
    const bins = await res.json();
    renderBins(bins);
  } catch (err) {
    binGrid.innerHTML = '<div class="empty-state">Could not load bin data.</div>';
  }
}

async function loadRoute() {
  try {
    const res = await apiFetch('/api/route/recommendation');
    const data = await res.json();
    if (!data.route || data.route.length === 0) {
      routeBox.innerHTML = `<div class="empty-state">${data.message || 'No bins currently need collection.'}</div>`;
      return;
    }
    routeBox.innerHTML = `
      <table class="data-table">
        <thead><tr><th>#</th><th>Bin</th><th>Location</th><th>Fill level</th><th>Distance from previous stop</th></tr></thead>
        <tbody>
          ${data.route.map((stop, i) => `
            <tr>
              <td>${i + 1}</td>
              <td>${stop.bin_name}</td>
              <td>${stop.location || '–'}</td>
              <td>${stop.fill_level}%</td>
              <td>${stop.distance_from_previous_km} km</td>
            </tr>`).join('')}
        </tbody>
      </table>
      <p style="margin-top:10px;font-size:13px;color:var(--ink-soft);">Total route distance: <strong>${data.total_distance_km} km</strong></p>
    `;
  } catch (err) {
    routeBox.innerHTML = '<div class="empty-state">Could not load route recommendation.</div>';
  }
}

// Initial load
loadBins();
loadRoute();

// Poll every 15s as a fallback even if sockets disconnect
setInterval(loadBins, 15000);
setInterval(loadRoute, 30000);

// Real-time push updates from the backend whenever a new reading arrives
const socket = io(API_BASE_URL);
socket.on('reading:new', () => { loadBins(); loadRoute(); });
socket.on('alert:new', () => { loadRoute(); });
