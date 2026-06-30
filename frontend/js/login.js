document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errorBox = document.getElementById('loginError');
  errorBox.style.display = 'none';

  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value;

  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();

    if (!res.ok) {
      errorBox.textContent = data.error || 'Login failed.';
      errorBox.style.display = 'block';
      return;
    }

    // Store the token + user info for use by dashboard.js / admin.js
    localStorage.setItem('sb_token', data.token);
    localStorage.setItem('sb_user', JSON.stringify(data.user));

    window.location.href = 'dashboard.html';
  } catch (err) {
    errorBox.textContent = 'Could not reach the server. Is the backend running?';
    errorBox.style.display = 'block';
  }
});
