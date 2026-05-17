const ALLOWED_SCOPES = [
  'catalog:read',
  'catalog:search',
  'orders:create',
  'orders:read',
  'orders:cancel',
];

let currentUserRole = 'member';

function setApiKeyUserRole(role) {
  currentUserRole = role || 'member';
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeClass(value) {
  return String(value ?? '').toLowerCase().replace(/[^a-z0-9_-]/g, '');
}

async function loadApiKeys() {
  try {
    const response = await fetch('/api/api-keys', {
      credentials: 'include',
    });

    if (response.status === 401) {
      window.location.href = '/index.html';
      return null;
    }

    if (!response.ok) {
      throw new Error('Failed to load API keys');
    }

    return response.json();
  } catch (err) {
    console.error('Load API keys error:', err);
    return null;
  }
}

async function approveApiKey(id, scopes) {
  const response = await fetch(`/api/api-keys/${id}/approve`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ scopes }),
  });

  if (!response.ok) {
    const data = await response.json();
    throw new Error(data.error || 'Failed to approve API key');
  }

  return response.json();
}

async function denyApiKey(id) {
  const response = await fetch(`/api/api-keys/${id}/deny`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({}),
  });

  if (!response.ok) {
    const data = await response.json();
    throw new Error(data.error || 'Failed to deny API key');
  }

  return response.json();
}

async function updateScopes(id, scopes) {
  const response = await fetch(`/api/api-keys/${id}/scopes`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ scopes }),
  });

  if (!response.ok) {
    const data = await response.json();
    throw new Error(data.error || 'Failed to update scopes');
  }

  return response.json();
}

function createScopeCheckbox(scope, checked, disabled = false) {
  const div = document.createElement('label');
  div.className = `scope-checkbox${disabled ? ' disabled' : ''}`;
  div.innerHTML = `
    <input type="checkbox" value="${scope}" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}>
    <span>${scope}</span>
  `;
  return div;
}

function createApiKeyCard(keyData, isPending) {
  const card = document.createElement('div');
  card.className = 'api-key-card';
  card.dataset.keyId = keyData.id;

  const statusClass = keyData.isActive ? 'active' : 'inactive';
  const statusLabel = keyData.isActive ? 'Active' : 'Inactive / Pending / Denied';
  const buyerStatusClass = escapeClass(keyData.buyer?.status || 'unknown');
  const isAdmin = currentUserRole === 'admin';

  const createdDate = keyData.createdAt ? new Date(keyData.createdAt).toLocaleDateString() : 'N/A';
  const lastUsedDate = keyData.lastUsedAt ? new Date(keyData.lastUsedAt).toLocaleDateString() : 'Never';
  const expiresDate = keyData.expiresAt ? new Date(keyData.expiresAt).toLocaleDateString() : 'Never';
  const isExpired = keyData.expiresAt && new Date(keyData.expiresAt) < new Date();

  let scopesHtml = '<div class="scopes-grid">';
  ALLOWED_SCOPES.forEach((scope) => {
    const isChecked = keyData.scopes && keyData.scopes.includes(scope);
    const checkbox = createScopeCheckbox(scope, isChecked, !isAdmin);
    scopesHtml += checkbox.outerHTML;
  });
  scopesHtml += '</div>';

  let warnings = '';
  if (!isAdmin) {
    warnings += '<div class="warning-message">View only: admin role is required to approve, deny, deactivate, or change scopes.</div>';
  }
  if (isExpired) {
    warnings += `<div class="warning-message">This key has expired.</div>`;
  }

  let actionsHtml = '';
  if (!isAdmin) {
    actionsHtml = '';
  } else if (isPending) {
    actionsHtml = `
      <button class="btn btn-success approve-btn">Approve</button>
      <button class="btn btn-danger deny-btn">Deny</button>
    `;
  } else {
    actionsHtml = `
      <button class="btn btn-primary save-scopes-btn" ${isExpired ? 'disabled' : ''}>Save Scopes</button>
      <button class="btn btn-danger deny-btn">Deactivate</button>
    `;
  }

  card.innerHTML = `
    <div class="api-key-header">
      <div class="api-key-title">
        <span class="api-key-label">${escapeHtml(keyData.label || 'Unnamed Key')}</span>
        <span class="api-key-prefix">${escapeHtml(keyData.keyPrefix || '')}...</span>
      </div>
      <span class="api-key-status ${statusClass}">${statusLabel}</span>
    </div>

    <div class="api-key-buyer">
      <div class="api-key-buyer-info">
        <span class="buyer-company">${escapeHtml(keyData.buyer?.companyName || 'Unknown Company')}</span>
        <span class="buyer-status ${buyerStatusClass}">Buyer: ${escapeHtml(keyData.buyer?.status || 'unknown')}</span>
      </div>
      <div class="contact-info">
        ${escapeHtml(keyData.contact?.fullName || '')} (${escapeHtml(keyData.contact?.role || '')}) - ${escapeHtml(keyData.contact?.email || '')}
      </div>
    </div>

    ${warnings}

    <div class="api-key-dates">
      <div class="date-item">
        <span class="date-label">Created</span>
        <span class="date-value">${createdDate}</span>
      </div>
      <div class="date-item">
        <span class="date-label">Last Used</span>
        <span class="date-value">${lastUsedDate}</span>
      </div>
      <div class="date-item">
        <span class="date-label">Expires</span>
        <span class="date-value ${isExpired ? 'expired' : ''}">${expiresDate}</span>
      </div>
    </div>

    <div class="scopes-section">
      <div class="scopes-title">Scopes</div>
      ${scopesHtml}
    </div>

    <div class="api-key-actions ${actionsHtml ? '' : 'hidden'}">
      ${actionsHtml}
    </div>
    <div class="action-message hidden"></div>
  `;

  return card;
}

function showActionMessage(card, message, isError = false) {
  let msgEl = card.querySelector('.action-message');
  if (!msgEl) {
    msgEl = document.createElement('div');
    msgEl.className = 'action-message';
    card.appendChild(msgEl);
  }
  msgEl.textContent = message;
  msgEl.className = `action-message ${isError ? 'error' : 'success'}`;
  msgEl.classList.remove('hidden');

  setTimeout(() => {
    msgEl.classList.add('hidden');
  }, 4000);
}

function attachCardEventListeners(card, keyData, isPending) {
  if (isPending) {
    const approveBtn = card.querySelector('.approve-btn');
    const denyBtn = card.querySelector('.deny-btn');

    if (approveBtn) {
      approveBtn.addEventListener('click', async () => {
        if (approveBtn.disabled) return;
        approveBtn.disabled = true;

        const checkboxes = card.querySelectorAll('.scopes-grid input:checked');
        const scopes = Array.from(checkboxes).map((cb) => cb.value);

        if (scopes.length === 0) {
          showActionMessage(card, 'Please select at least one scope.', true);
          approveBtn.disabled = false;
          return;
        }

        try {
          await approveApiKey(keyData.id, scopes);
          showActionMessage(card, 'API key approved successfully.');
          setTimeout(() => window.location.reload(), 1500);
        } catch (err) {
          showActionMessage(card, err.message, true);
          approveBtn.disabled = false;
        }
      });
    }

    if (denyBtn) {
      denyBtn.addEventListener('click', async () => {
        if (denyBtn.disabled) return;
        denyBtn.disabled = true;

        try {
          await denyApiKey(keyData.id);
          showActionMessage(card, 'API key request deleted.');
          setTimeout(() => window.location.reload(), 1500);
        } catch (err) {
          showActionMessage(card, err.message, true);
          denyBtn.disabled = false;
        }
      });
    }
  } else {
    const saveScopesBtn = card.querySelector('.save-scopes-btn');
    const denyBtn = card.querySelector('.deny-btn');

    if (saveScopesBtn) {
      saveScopesBtn.addEventListener('click', async () => {
        if (saveScopesBtn.disabled) return;
        saveScopesBtn.disabled = true;

        const checkboxes = card.querySelectorAll('.scopes-grid input:checked');
        const scopes = Array.from(checkboxes).map((cb) => cb.value);

        try {
          await updateScopes(keyData.id, scopes);
          showActionMessage(card, 'Scopes updated successfully.');
        } catch (err) {
          showActionMessage(card, err.message, true);
        } finally {
          saveScopesBtn.disabled = false;
        }
      });
    }

    if (denyBtn) {
      denyBtn.addEventListener('click', async () => {
        if (!confirm('Delete this API key from the database? This cannot be undone.')) {
          return;
        }
        denyBtn.disabled = true;

        try {
          await denyApiKey(keyData.id);
          showActionMessage(card, 'API key deleted.');
          setTimeout(() => window.location.reload(), 1500);
        } catch (err) {
          showActionMessage(card, err.message, true);
          denyBtn.disabled = false;
        }
      });
    }
  }
}

function renderApiKeys(data) {
  const pendingLoading = document.getElementById('pendingLoading');
  const pendingError = document.getElementById('pendingError');
  const pendingEmpty = document.getElementById('pendingEmpty');
  const pendingList = document.getElementById('pendingList');

  const activeLoading = document.getElementById('activeLoading');
  const activeError = document.getElementById('activeError');
  const activeEmpty = document.getElementById('activeEmpty');
  const activeList = document.getElementById('activeList');

  if (!data) {
    if (pendingLoading) pendingLoading.classList.add('hidden');
    if (pendingError) {
      pendingError.textContent = 'Failed to load pending requests.';
      pendingError.classList.remove('hidden');
    }
    if (activeLoading) activeLoading.classList.add('hidden');
    if (activeError) {
      activeError.textContent = 'Failed to load active keys.';
      activeError.classList.remove('hidden');
    }
    return;
  }

  if (pendingLoading) pendingLoading.classList.add('hidden');
  if (activeLoading) activeLoading.classList.add('hidden');
  if (pendingList) pendingList.innerHTML = '';
  if (activeList) activeList.innerHTML = '';

  if (data.pending && data.pending.length > 0) {
    if (pendingEmpty) pendingEmpty.classList.add('hidden');
    data.pending.forEach((key) => {
      const card = createApiKeyCard(key, true);
      attachCardEventListeners(card, key, true);
      pendingList.appendChild(card);
    });
  } else {
    if (pendingEmpty) pendingEmpty.classList.remove('hidden');
  }

  if (data.active && data.active.length > 0) {
    if (activeEmpty) activeEmpty.classList.add('hidden');
    data.active.forEach((key) => {
      const card = createApiKeyCard(key, false);
      attachCardEventListeners(card, key, false);
      activeList.appendChild(card);
    });
  } else {
    if (activeEmpty) activeEmpty.classList.remove('hidden');
  }
}
