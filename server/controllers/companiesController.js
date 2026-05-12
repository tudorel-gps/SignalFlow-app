const express = require('express');
const router = express.Router();
const { pool } = require('../index');

// Get all monitored companies for a user
router.get('/', async (req, res) => {
  try {
    const { user_id } = req.query;
    const { page = 1, limit = 20 } = req.query;
    
    const offset = (page - 1) * limit;
    
    let whereClause = 'WHERE 1=1';
    const params = [];
    let paramIndex = 1;
    
    if (user_id) {
      whereClause += ` AND mc.user_id = $${paramIndex++}`;
      params.push(user_id);
    }
    
    const query = `
      SELECT 
        mc.*,
        c.name as customer_name,
        u.email as user_email,
        u.first_name,
        u.last_name,
        COUNT(s.id) as signal_count,
        MAX(s.detected_at) as last_signal_date
      FROM monitored_companies mc
      JOIN companies c ON mc.company_id = c.id
      JOIN users u ON mc.user_id = u.id
      LEFT JOIN signals s ON mc.id = s.monitored_company_id
      ${whereClause}
      GROUP BY mc.id, c.name, u.email, u.first_name, u.last_name
      ORDER BY mc.created_at DESC
      LIMIT $${paramIndex++} OFFSET $${paramIndex++}
    `;
    
    params.push(limit, offset);
    
    const result = await pool.query(query, params);
    
    // Get total count
    const countQuery = `
      SELECT COUNT(*) as total
      FROM monitored_companies mc
      JOIN companies c ON mc.company_id = c.id
      JOIN users u ON mc.user_id = u.id
      ${whereClause}
    `;
    
    const countResult = await pool.query(countQuery, params.slice(0, -2));
    const total = parseInt(countResult.rows[0].total);
    
    res.json({
      companies: result.rows,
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

// Get monitored company details
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    const query = `
      SELECT 
        mc.*,
        c.name as customer_name,
        u.email as user_email,
        u.first_name,
        u.last_name
      FROM monitored_companies mc
      JOIN companies c ON mc.company_id = c.id
      JOIN users u ON mc.user_id = u.id
      WHERE mc.id = $1
    `;
    
    const result = await pool.query(query, [id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Monitored company not found' });
    }
    
    // Get recent signals for this company
    const signalsQuery = `
      SELECT 
        s.*,
        st.name as signal_type_name,
        st.category as signal_category,
        jl.title as job_title
      FROM signals s
      JOIN signal_types st ON s.signal_type_id = st.id
      LEFT JOIN job_listings jl ON s.job_listing_id = jl.id
      WHERE s.monitored_company_id = $1
      ORDER BY s.detected_at DESC
      LIMIT 10
    `;
    
    const signalsResult = await pool.query(signalsQuery, [id]);
    
    // Get recent job listings for this company
    const jobsQuery = `
      SELECT 
        jl.*,
        COUNT(s.id) as signal_count
      FROM job_listings jl
      LEFT JOIN signals s ON jl.id = s.job_listing_id
      WHERE jl.company_domain = (SELECT target_domain FROM monitored_companies WHERE id = $1)
        AND jl.posted_date >= NOW() - INTERVAL '30 days'
      GROUP BY jl.id
      ORDER BY jl.posted_date DESC
      LIMIT 10
    `;
    
    const jobsResult = await pool.query(jobsQuery, [id]);
    
    res.json({
      company: result.rows[0],
      recent_signals: signalsResult.rows,
      recent_jobs: jobsResult.rows
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Add new monitored company
router.post('/', async (req, res) => {
  try {
    const {
      user_id,
      target_company_name,
      target_domain,
      industry,
      employee_size,
      location,
      monitoring_keywords,
      signal_preferences
    } = req.body;
    
    if (!user_id || !target_company_name) {
      return res.status(400).json({ error: 'user_id and target_company_name are required' });
    }
    
    // Get user's company
    const userCompanyQuery = 'SELECT company_id FROM users WHERE id = $1';
    const userCompanyResult = await pool.query(userCompanyQuery, [user_id]);
    
    if (userCompanyResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    const company_id = userCompanyResult.rows[0].company_id;
    
    // Insert monitored company
    const query = `
      INSERT INTO monitored_companies (
        company_id, user_id, target_company_name, target_domain,
        industry, employee_size, location, monitoring_keywords, signal_preferences
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `;
    
    const values = [
      company_id,
      user_id,
      target_company_name,
      target_domain || null,
      industry || null,
      employee_size || null,
      location || null,
      JSON.stringify(monitoring_keywords || []),
      JSON.stringify(signal_preferences || {})
    ];
    
    const result = await pool.query(query, values);
    
    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (error.code === '23505') { // Unique constraint violation
      res.status(409).json({ error: 'Company is already being monitored' });
    } else {
      res.status(500).json({ error: error.message });
    }
  }
});

// Update monitored company
router.patch('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      target_company_name,
      target_domain,
      industry,
      employee_size,
      location,
      monitoring_keywords,
      signal_preferences,
      is_active
    } = req.body;
    
    const updates = [];
    const values = [];
    let paramIndex = 1;
    
    if (target_company_name !== undefined) {
      updates.push(`target_company_name = $${paramIndex++}`);
      values.push(target_company_name);
    }
    
    if (target_domain !== undefined) {
      updates.push(`target_domain = $${paramIndex++}`);
      values.push(target_domain);
    }
    
    if (industry !== undefined) {
      updates.push(`industry = $${paramIndex++}`);
      values.push(industry);
    }
    
    if (employee_size !== undefined) {
      updates.push(`employee_size = $${paramIndex++}`);
      values.push(employee_size);
    }
    
    if (location !== undefined) {
      updates.push(`location = $${paramIndex++}`);
      values.push(location);
    }
    
    if (monitoring_keywords !== undefined) {
      updates.push(`monitoring_keywords = $${paramIndex++}`);
      values.push(JSON.stringify(monitoring_keywords));
    }
    
    if (signal_preferences !== undefined) {
      updates.push(`signal_preferences = $${paramIndex++}`);
      values.push(JSON.stringify(signal_preferences));
    }
    
    if (is_active !== undefined) {
      updates.push(`is_active = $${paramIndex++}`);
      values.push(is_active);
    }
    
    if (updates.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }
    
    updates.push(`updated_at = CURRENT_TIMESTAMP`);
    values.push(id);
    
    const query = `
      UPDATE monitored_companies 
      SET ${updates.join(', ')}
      WHERE id = $${paramIndex}
      RETURNING *
    `;
    
    const result = await pool.query(query, values);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Monitored company not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete monitored company
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    const query = 'DELETE FROM monitored_companies WHERE id = $1 RETURNING *';
    const result = await pool.query(query, [id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Monitored company not found' });
    }
    
    res.json({ message: 'Monitored company deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get company statistics
router.get('/stats/dashboard', async (req, res) => {
  try {
    const { user_id } = req.query;
    
    const whereClause = user_id ? 'WHERE mc.user_id = $1' : 'WHERE 1=1';
    const params = user_id ? [user_id] : [];
    
    // Total monitored companies
    const totalQuery = `
      SELECT COUNT(*) as total
      FROM monitored_companies mc
      ${whereClause}
    `;
    
    // Active monitored companies
    const activeQuery = `
      SELECT COUNT(*) as active
      FROM monitored_companies mc
      ${whereClause} AND mc.is_active = true
    `;
    
    // Companies with recent signals
    const signalsQuery = `
      SELECT COUNT(DISTINCT mc.id) as with_signals
      FROM monitored_companies mc
      JOIN signals s ON mc.id = s.monitored_company_id
      ${whereClause} AND s.detected_at >= NOW() - INTERVAL '7 days'
    `;
    
    // Industry breakdown
    const industryQuery = `
      SELECT 
        mc.industry,
        COUNT(*) as count
      FROM monitored_companies mc
      ${whereClause}
      GROUP BY mc.industry
      ORDER BY count DESC
    `;
    
    const [totalResult, activeResult, signalsResult, industryResult] = await Promise.all([
      pool.query(totalQuery, params),
      pool.query(activeQuery, params),
      pool.query(signalsQuery, params),
      pool.query(industryQuery, params)
    ]);
    
    res.json({
      total: parseInt(totalResult.rows[0].total),
      active: parseInt(activeResult.rows[0].active),
      with_recent_signals: parseInt(signalsResult.rows[0].with_signals),
      industry_breakdown: industryResult.rows
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
