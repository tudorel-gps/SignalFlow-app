const express = require('express');
const router = express.Router();
const { pool } = require('../index');

// Get all signals for a user
router.get('/', async (req, res) => {
  try {
    const { user_id } = req.query;
    const { page = 1, limit = 20, priority, status, category } = req.query;
    
    const offset = (page - 1) * limit;
    
    let whereClause = 'WHERE 1=1';
    const params = [];
    let paramIndex = 1;
    
    if (user_id) {
      whereClause += ` AND mc.user_id = $${paramIndex++}`;
      params.push(user_id);
    }
    
    if (priority) {
      whereClause += ` AND s.priority_level = $${paramIndex++}`;
      params.push(priority);
    }
    
    if (status) {
      whereClause += ` AND s.status = $${paramIndex++}`;
      params.push(status);
    }
    
    if (category) {
      whereClause += ` AND st.category = $${paramIndex++}`;
      params.push(category);
    }
    
    const query = `
      SELECT 
        s.*,
        st.name as signal_type_name,
        st.category as signal_category,
        mc.target_company_name,
        mc.target_domain,
        u.email as user_email,
        jl.title as job_title,
        jl.company_name as job_company
      FROM signals s
      JOIN signal_types st ON s.signal_type_id = st.id
      JOIN monitored_companies mc ON s.monitored_company_id = mc.id
      JOIN users u ON mc.user_id = u.id
      LEFT JOIN job_listings jl ON s.job_listing_id = jl.id
      ${whereClause}
      ORDER BY s.detected_at DESC
      LIMIT $${paramIndex++} OFFSET $${paramIndex++}
    `;
    
    params.push(limit, offset);
    
    const result = await pool.query(query, params);
    
    // Get total count
    const countQuery = `
      SELECT COUNT(*) as total
      FROM signals s
      JOIN signal_types st ON s.signal_type_id = st.id
      JOIN monitored_companies mc ON s.monitored_company_id = mc.id
      JOIN users u ON mc.user_id = u.id
      ${whereClause}
    `;
    
    const countResult = await pool.query(countQuery, params.slice(0, -2));
    const total = parseInt(countResult.rows[0].total);
    
    res.json({
      signals: result.rows,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get signal details
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    const query = `
      SELECT 
        s.*,
        st.name as signal_type_name,
        st.category as signal_category,
        st.description as signal_type_description,
        mc.target_company_name,
        mc.target_domain,
        mc.industry as target_industry,
        mc.location as target_location,
        u.email as user_email,
        u.first_name,
        u.last_name,
        jl.title as job_title,
        jl.company_name as job_company,
        jl.location as job_location,
        jl.department as job_department,
        jl.seniority_level as job_seniority,
        jl.salary_min,
        jl.salary_max,
        jl.posted_date,
        jl.application_url
      FROM signals s
      JOIN signal_types st ON s.signal_type_id = st.id
      JOIN monitored_companies mc ON s.monitored_company_id = mc.id
      JOIN users u ON mc.user_id = u.id
      LEFT JOIN job_listings jl ON s.job_listing_id = jl.id
      WHERE s.id = $1
    `;
    
    const result = await pool.query(query, [id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Signal not found' });
    }
    
    // Get signal history
    const historyQuery = `
      SELECT * FROM signal_history 
      WHERE signal_id = $1 
      ORDER BY created_at DESC
    `;
    
    const historyResult = await pool.query(historyQuery, [id]);
    
    res.json({
      signal: result.rows[0],
      history: historyResult.rows
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update signal status
router.patch('/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status, notes } = req.body;
    const { user_id } = req.body;
    
    if (!status) {
      return res.status(400).json({ error: 'Status is required' });
    }
    
    // Update signal
    const updateQuery = `
      UPDATE signals 
      SET status = $1, updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
      RETURNING *
    `;
    
    const updateResult = await pool.query(updateQuery, [status, id]);
    
    if (updateResult.rows.length === 0) {
      return res.status(404).json({ error: 'Signal not found' });
    }
    
    // Add to history
    const historyQuery = `
      INSERT INTO signal_history (signal_id, user_id, action, notes)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `;
    
    await pool.query(historyQuery, [id, user_id, status, notes || '']);
    
    res.json(updateResult.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get signal statistics
router.get('/stats/dashboard', async (req, res) => {
  try {
    const { user_id, timeframe_days = 30 } = req.query;
    
    const whereClause = user_id ? `WHERE mc.user_id = $1` : 'WHERE 1=1';
    const params = user_id ? [user_id] : [];
    
    // Signal counts by priority
    const priorityQuery = `
      SELECT 
        s.priority_level,
        COUNT(*) as count
      FROM signals s
      JOIN monitored_companies mc ON s.monitored_company_id = mc.id
      ${whereClause}
      AND s.detected_at >= NOW() - INTERVAL '${timeframe_days} days'
      GROUP BY s.priority_level
      ORDER BY s.priority_level
    `;
    
    // Signal counts by category
    const categoryQuery = `
      SELECT 
        st.category,
        COUNT(*) as count
      FROM signals s
      JOIN signal_types st ON s.signal_type_id = st.id
      JOIN monitored_companies mc ON s.monitored_company_id = mc.id
      ${whereClause}
      AND s.detected_at >= NOW() - INTERVAL '${timeframe_days} days'
      GROUP BY st.category
      ORDER BY count DESC
    `;
    
    // Signal counts by status
    const statusQuery = `
      SELECT 
        s.status,
        COUNT(*) as count
      FROM signals s
      JOIN monitored_companies mc ON s.monitored_company_id = mc.id
      ${whereClause}
      AND s.detected_at >= NOW() - INTERVAL '${timeframe_days} days'
      GROUP BY s.status
      ORDER BY count DESC
    `;
    
    // Recent signals trend
    const trendQuery = `
      SELECT 
        DATE(s.detected_at) as date,
        COUNT(*) as count
      FROM signals s
      JOIN monitored_companies mc ON s.monitored_company_id = mc.id
      ${whereClause}
      AND s.detected_at >= NOW() - INTERVAL '${timeframe_days} days'
      GROUP BY DATE(s.detected_at)
      ORDER BY date DESC
    `;
    
    const [priorityResult, categoryResult, statusResult, trendResult] = await Promise.all([
      pool.query(priorityQuery, params),
      pool.query(categoryQuery, params),
      pool.query(statusQuery, params),
      pool.query(trendQuery, params)
    ]);
    
    res.json({
      priority: priorityResult.rows,
      category: categoryResult.rows,
      status: statusResult.rows,
      trend: trendResult.rows
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get signal types
router.get('/types/list', async (req, res) => {
  try {
    const query = `
      SELECT * FROM signal_types 
      WHERE is_active = true 
      ORDER BY priority_level, name
    `;
    
    const result = await pool.query(query);
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
