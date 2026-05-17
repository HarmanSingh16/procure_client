async function initDashboard() {
  try {
    const user = await getCurrentUser();

    if (!user) {
      window.location.href = '/index.html';
      return;
    }

    const userEmailEl = document.getElementById('userEmail');
    if (userEmailEl) {
      userEmailEl.textContent = `${user.email} (${user.role || 'member'})`;
    }

    if (typeof setApiKeyUserRole === 'function') {
      setApiKeyUserRole(user.role);
    }

    const summaryData = await loadAnalyticsSummary();
    renderAnalyticsSummary(summaryData);

    const timeseriesData = await loadTimeseries('7d');
    renderTimeseries(timeseriesData);

    const apiKeysData = await loadApiKeys();
    renderApiKeys(apiKeysData);

  } catch (err) {
    console.error('Dashboard initialization error:', err);
    window.location.href = '/index.html';
  }
}

if (typeof window !== 'undefined') {
  const path = window.location.pathname;
  if (path === '/dashboard.html' || path.endsWith('/dashboard.html')) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initDashboard);
    } else {
      initDashboard();
    }
  }
}
