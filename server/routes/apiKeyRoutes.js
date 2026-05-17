const express = require('express');
const { sellerPool } = require('../db');

const router = express.Router();

const ALLOWED_SCOPES = [
  'catalog:read',
  'catalog:search',
  'orders:create',
  'orders:read',
  'orders:cancel',
];

function validateScopes(scopes) {
  if (!Array.isArray(scopes)) return false;
  return scopes.every((s) => ALLOWED_SCOPES.includes(s));
}

function requireAdmin(req, res, next) {
  if (req.session.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Admin role required.' });
  }
  next();
}

function validateUUID(id) {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(id);
}

router.get('/', async (req, res) => {
  try {
    const query = `
      SELECT
        ak.id,
        ak.key_prefix,
        ak.label,
        ak.scopes,
        ak.is_active,
        ak.expires_at,
        ak.last_used_at,
        ak.created_at,
        bc.full_name,
        bc.email,
        bc.role,
        bc.is_active AS contact_is_active,
        b.company_name,
        b.status AS buyer_status
      FROM api_keys ak
      JOIN buyer_contacts bc ON bc.id = ak.contact_id
      JOIN buyers b ON b.id = bc.buyer_id
      ORDER BY ak.created_at DESC
    `;
    const result = await sellerPool.query(query);

    const pending = [];
    const active = [];

    result.rows.forEach((row) => {
      const key = {
        id: row.id,
        keyPrefix: row.key_prefix,
        label: row.label,
        scopes: row.scopes || [],
        isActive: row.is_active,
        expiresAt: row.expires_at,
        lastUsedAt: row.last_used_at,
        createdAt: row.created_at,
        contact: {
          fullName: row.full_name,
          email: row.email,
          role: row.role,
          isActive: row.contact_is_active,
        },
        buyer: {
          companyName: row.company_name,
          status: row.buyer_status,
        },
      };

      if (row.is_active) {
        active.push(key);
      } else {
        pending.push(key);
      }
    });

    res.json({ pending, active });
  } catch (err) {
    console.error('Error fetching API keys:', err);
    res.status(500).json({ error: 'Failed to fetch API keys.' });
  }
});

router.patch('/:id/approve', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { scopes } = req.body;

    if (!validateUUID(id)) {
      return res.status(400).json({ error: 'Invalid API key ID.' });
    }

    if (!validateScopes(scopes)) {
      return res.status(400).json({ error: 'Invalid scope(s) provided.' });
    }

    if (scopes.length === 0) {
      return res.status(400).json({ error: 'At least one scope is required to approve an API key.' });
    }

    const client = await sellerPool.connect();

    let result;
    try {
      await client.query('BEGIN');

      const buyerUpdateQuery = `
        UPDATE buyers b
        SET status = 'active'
        FROM buyer_contacts bc
        JOIN api_keys ak ON ak.contact_id = bc.id
        WHERE b.id = bc.buyer_id
          AND ak.id = $1
        RETURNING b.id, b.status
      `;
      const buyerResult = await client.query(buyerUpdateQuery, [id]);

      if (buyerResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'API key or linked buyer not found.' });
      }

      await client.query(`
        UPDATE buyer_contacts bc
        SET is_active = true
        FROM api_keys ak
        WHERE bc.id = ak.contact_id
          AND ak.id = $1
      `, [id]);

      const updateQuery = `
        UPDATE api_keys
        SET is_active = true, scopes = $1::text[]
        WHERE id = $2
        RETURNING *
      `;
      result = await client.query(updateQuery, [scopes, id]);

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'API key not found.' });
    }

    res.json({ message: 'API key approved.', apiKey: result.rows[0] });
  } catch (err) {
    console.error('Error approving API key:', err);
    res.status(500).json({ error: 'Failed to approve API key.' });
  }
});

router.patch('/:id/deny', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    if (!validateUUID(id)) {
      return res.status(400).json({ error: 'Invalid API key ID.' });
    }

    const deleteQuery = `
      DELETE FROM api_keys
      WHERE id = $1
      RETURNING *
    `;
    const result = await sellerPool.query(deleteQuery, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'API key not found.' });
    }

    res.json({ message: 'API key deleted.', apiKey: result.rows[0] });
  } catch (err) {
    console.error('Error deleting API key:', err);
    res.status(500).json({ error: 'Failed to delete API key.' });
  }
});

router.patch('/:id/scopes', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { scopes } = req.body;

    if (!validateUUID(id)) {
      return res.status(400).json({ error: 'Invalid API key ID.' });
    }

    if (!validateScopes(scopes)) {
      return res.status(400).json({ error: 'Invalid scope(s) provided.' });
    }

    const updateQuery = `
      UPDATE api_keys
      SET scopes = $1::text[]
      WHERE id = $2
      RETURNING *
    `;
    const result = await sellerPool.query(updateQuery, [scopes, id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'API key not found.' });
    }

    res.json({ message: 'Scopes updated.', apiKey: result.rows[0] });
  } catch (err) {
    console.error('Error updating scopes:', err);
    res.status(500).json({ error: 'Failed to update scopes.' });
  }
});

module.exports = router;
module.exports.ALLOWED_SCOPES = ALLOWED_SCOPES;
