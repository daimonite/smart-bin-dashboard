// Redirects to login if there's no token. Include this on every protected page.
const sbToken = localStorage.getItem('sb_token');
const sbUser = JSON.parse(localStorage.getItem('sb_user') || 'null');

if (!sbToken || !sbUser) {
  window.location.href = 'login.html';
}

// Wrapper around fetch() that automatically attaches the auth header
// and sends the user back to login if the session has expired.
async function apiFetch(path, options = {}) {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${sbToken}`,
      ...(options.headers || {})
    }
  });
  if (res.status === 401) {
    localStorage.removeItem('sb_token');
    localStorage.removeItem('sb_user');
    window.location.href = 'login.html';
    throw new Error('Session expired');
  }
  return res;
}

function logout() {
  localStorage.removeItem('sb_token');
  localStorage.removeItem('sb_user');
  window.location.href = 'login.html';
}

// Fill in the username + hide admin links for non-admins, run on each page
function applyUserChrome() {
  const nameEl = document.getElementById('currentUserName');
  if (nameEl) nameEl.textContent = `${sbUser.full_name} (${sbUser.role})`;

  if (sbUser.role !== 'admin') {
    document.querySelectorAll('.admin-only').forEach(el => el.style.display = 'none');
  }
}
