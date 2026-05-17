const express = require('express');
const { analyticsPool } = require('../db');

const router = express.Router();

router.get('/summary', async (req, res) => {
  try {
    const businessId = req.session.user.businessId;

    const businessQuery = `
      SELECT business_id, name, status, plan_tier
      FROM businesses
      WHERE business_id = $1
    `;
    const businessResult = await analyticsPool.query(businessQuery, [businessId]);

    if (businessResult.rows.length === 0) {
      return res.status(404).json({ error: 'Business not found.' });
    }

    const business = businessResult.rows[0];

    const metricsQuery = `
      SELECT
        COALESCE(SUM(read_operations_executed), 0) AS read_operations_executed,
        COALESCE(SUM(write_operations_executed), 0) AS write_operations_executed,
        COALESCE(SUM(complex_joins_resolved), 0) AS complex_joins_resolved,
        COALESCE(SUM(aborted_violating_queries), 0) AS aborted_violating_queries,
        MAX(recorded_at) AS latest_recorded_at
      FROM operation_metrics
      WHERE business_id = $1
    `;
    const metricsResult = await analyticsPool.query(metricsQuery, [businessId]);
    const metrics = metricsResult.rows[0];

    res.json({
      business: {
        businessId: business.business_id,
        name: business.name,
        status: business.status,
        planTier: business.plan_tier,
      },
      totals: {
        readOperationsExecuted: parseInt(metrics.read_operations_executed, 10),
        writeOperationsExecuted: parseInt(metrics.write_operations_executed, 10),
        complexJoinsResolved: parseInt(metrics.complex_joins_resolved, 10),
        abortedViolatingQueries: parseInt(metrics.aborted_violating_queries, 10),
      },
      latestSnapshot: {
        recordedAt: metrics.latest_recorded_at,
      },
    });
  } catch (err) {
    console.error('Error fetching analytics summary:', err);
    res.status(500).json({ error: 'Failed to fetch analytics summary.' });
  }
});

router.get('/timeseries', async (req, res) => {
  try {
    const businessId = req.session.user.businessId;

    const { range = '7d' } = req.query;

    let groupBy;
    let hoursBack;

    switch (range) {
      case '24h':
        groupBy = 'hour';
        hoursBack = 24;
        break;
      case '7d':
        groupBy = 'day';
        hoursBack = 24 * 7;
        break;
      case '30d':
        groupBy = 'day';
        hoursBack = 24 * 30;
        break;
      case '90d':
        groupBy = 'day';
        hoursBack = 24 * 90;
        break;
      default:
        return res.status(400).json({ error: 'Invalid range. Use 24h, 7d, 30d, or 90d.' });
    }

    const query = `
      SELECT
        DATE_TRUNC('${groupBy}', recorded_at) AS time_bucket,
        SUM(read_operations_executed) AS read_operations,
        SUM(write_operations_executed) AS write_operations,
        SUM(complex_joins_resolved) AS complex_joins,
        SUM(aborted_violating_queries) AS aborted_queries
      FROM operation_metrics
      WHERE business_id = $1
        AND recorded_at >= NOW() - ($2::int * INTERVAL '1 hour')
      GROUP BY time_bucket
      ORDER BY time_bucket ASC
    `;

    const result = await analyticsPool.query(query, [businessId, hoursBack]);

    const series = result.rows.map((row) => ({
      timestamp: row.time_bucket,
      readOperations: parseInt(row.read_operations, 10) || 0,
      writeOperations: parseInt(row.write_operations, 10) || 0,
      complexJoins: parseInt(row.complex_joins, 10) || 0,
      abortedQueries: parseInt(row.aborted_queries, 10) || 0,
    }));

    res.json({ range, series });
  } catch (err) {
    console.error('Error fetching timeseries:', err);
    res.status(500).json({ error: 'Failed to fetch timeseries data.' });
  }
});

module.exports = router;
