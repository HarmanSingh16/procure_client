async function loadAnalyticsSummary() {
  try {
    const response = await fetch('/api/analytics/summary', {
      credentials: 'include',
    });

    if (response.status === 401) {
      window.location.href = '/index.html';
      return null;
    }

    if (!response.ok) {
      throw new Error('Failed to load analytics');
    }

    return response.json();
  } catch (err) {
    console.error('Analytics summary error:', err);
    return null;
  }
}

async function loadTimeseries(range = '7d') {
  try {
    const response = await fetch(`/api/analytics/timeseries?range=${range}`, {
      credentials: 'include',
    });

    if (response.status === 401) {
      window.location.href = '/index.html';
      return null;
    }

    if (!response.ok) {
      throw new Error('Failed to load timeseries');
    }

    return response.json();
  } catch (err) {
    console.error('Timeseries error:', err);
    return null;
  }
}

function renderAnalyticsSummary(data) {
  const businessInfo = document.getElementById('businessInfo');
  const analyticsCards = document.getElementById('analyticsCards');
  const analyticsLoading = document.getElementById('analyticsLoading');
  const analyticsError = document.getElementById('analyticsError');

  if (analyticsLoading) analyticsLoading.classList.add('hidden');

  if (!data) {
    if (analyticsError) {
      analyticsError.textContent = 'Failed to load analytics.';
      analyticsError.classList.remove('hidden');
    }
    return;
  }

  const { business, totals } = data;

  if (business) {
    if (businessInfo) {
      const businessName = document.getElementById('businessName');
      const businessStatus = document.getElementById('businessStatus');
      const planTier = document.getElementById('planTier');

      if (businessName) businessName.textContent = business.name || 'Unknown';
      if (businessStatus) {
        businessStatus.textContent = business.status || 'unknown';
        businessStatus.className = `status-badge ${business.status || 'unknown'}`;
      }
      if (planTier) planTier.textContent = business.planTier || 'free';
      businessInfo.classList.remove('hidden');
    }
  }

  if (totals) {
    const fields = [
      { id: 'readOperations', value: totals.readOperationsExecuted },
      { id: 'writeOperations', value: totals.writeOperationsExecuted },
      { id: 'complexJoins', value: totals.complexJoinsResolved },
      { id: 'abortedQueries', value: totals.abortedViolatingQueries },
    ];

    fields.forEach(({ id, value }) => {
      const el = document.getElementById(id);
      if (el) el.textContent = typeof value === 'number' ? value.toLocaleString() : value;
    });
  }

  if (analyticsCards) analyticsCards.classList.remove('hidden');
}

function renderTimeseries(data) {
  const container = document.getElementById('timeseriesTableContainer');
  const tbody = document.getElementById('timeseriesBody');

  if (!container || !tbody) return;

  if (!data || !data.series || data.series.length === 0) {
    container.classList.add('hidden');
    return;
  }

  tbody.innerHTML = '';

  data.series.forEach((row) => {
    const tr = document.createElement('tr');
    const date = new Date(row.timestamp);
    tr.innerHTML = `
      <td>${date.toLocaleString()}</td>
      <td>${row.readOperations.toLocaleString()}</td>
      <td>${row.writeOperations.toLocaleString()}</td>
      <td>${row.complexJoins.toLocaleString()}</td>
      <td>${row.abortedQueries.toLocaleString()}</td>
    `;
    tbody.appendChild(tr);
  });

  container.classList.remove('hidden');
}

if (typeof window !== 'undefined') {
  const rangeSelect = document.getElementById('rangeSelect');
  const refreshBtn = document.getElementById('refreshTimeseriesBtn');

  if (rangeSelect && refreshBtn) {
    const loadAndRenderTimeseries = async () => {
      const range = rangeSelect.value;
      const data = await loadTimeseries(range);
      renderTimeseries(data);
    };

    refreshBtn.addEventListener('click', loadAndRenderTimeseries);
    rangeSelect.addEventListener('change', loadAndRenderTimeseries);
  }
}