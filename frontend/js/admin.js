applyUserChrome();

// Block non-admins from this page entirely
if (sbUser.role !== 'admin') {
  alert('Admins only.');
  window.location.href = 'dashboard.html';
}

const binsTableBody = document.getElementById('binsTableBody');
const usersTableBody = document.getElementById('usersTableBody');

async function loadBins() {
  const res = await apiFetch('/api/bins');
  const bins = await res.json();
  if (bins.length === 0) {
    binsTableBody.innerHTML = '<tr><td colspan="7">No bins registered yet.</td></tr>';
    return;
  }
  binsTableBody.innerHTML = bins.map(b => `
    <tr>
      <td>${b.sensor_id}</td>
      <td>${b.bin_name}</td>
      <td>${b.location || '–'}</td>
      <td>${b.bin_height_cm}</td>
      <td>${b.alert_threshold}%</td>
      <td>${b.status}</td>
      <td><button class="btn danger" onclick="deleteBin(${b.id})">Delete</button></td>
    </tr>`).join('');
}

async function loadUsers() {
  const res = await apiFetch('/api/auth/users');
  const users = await res.json();
  usersTableBody.innerHTML = users.map(u => `
    <tr>
      <td>${u.full_name}</td>
      <td>${u.username}</td>
      <td>${u.role}</td>
      <td>${u.id === sbUser.id ? '' : `<button class="btn danger" onclick="deleteUser(${u.id})">Delete</button>`}</td>
    </tr>`).join('');
}

document.getElementById('binForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = {
    sensor_id: document.getElementById('sensor_id').value.trim(),
    bin_name: document.getElementById('bin_name').value.trim(),
    location: document.getElementById('location').value.trim(),
    latitude: document.getElementById('latitude').value || null,
    longitude: document.getElementById('longitude').value || null,
    bin_height_cm: parseInt(document.getElementById('bin_height_cm').value) || 100,
    alert_threshold: parseInt(document.getElementById('alert_threshold').value) || 80
  };
  const res = await apiFetch('/api/bins', { method: 'POST', body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) { alert(data.error || 'Could not add bin.'); return; }
  e.target.reset();
  document.getElementById('bin_height_cm').value = 100;
  document.getElementById('alert_threshold').value = 80;
  loadBins();
});

async function deleteBin(id) {
  if (!confirm('Delete this bin and all its readings?')) return;
  await apiFetch(`/api/bins/${id}`, { method: 'DELETE' });
  loadBins();
}

document.getElementById('userForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = {
    full_name: document.getElementById('full_name').value.trim(),
    username: document.getElementById('new_username').value.trim(),
    password: document.getElementById('new_password').value,
    role: document.getElementById('role').value
  };
  const res = await apiFetch('/api/auth/users', { method: 'POST', body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) { alert(data.error || 'Could not create user.'); return; }
  e.target.reset();
  loadUsers();
});

async function deleteUser(id) {
  if (!confirm('Delete this user account?')) return;
  await apiFetch(`/api/auth/users/${id}`, { method: 'DELETE' });
  loadUsers();
}

loadBins();
loadUsers();
