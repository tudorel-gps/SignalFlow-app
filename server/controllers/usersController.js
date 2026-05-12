const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../index');

// Register new user
router.post('/register', async (req, res) => {
  try {
    const { email, password, first_name, last_name, company_name } = req.body;
    
    // Validate required fields
    if (!email || !password || !first_name || !last_name) {
      return res.status(400).json({ error: 'Email, password, first_name, and last_name are required' });
    }
    
    // Check if user already exists
    const existingUserQuery = 'SELECT id FROM users WHERE email = $1';
    const existingUserResult = await pool.query(existingUserQuery, [email]);
    
    if (existingUserResult.rows.length > 0) {
      return res.status(409).json({ error: 'User with this email already exists' });
    }
    
    // Hash password
    const saltRounds = 10;
    const password_hash = await bcrypt.hash(password, saltRounds);
    
    // Create or get company
    let company_id;
    if (company_name) {
      const companyQuery = `
        INSERT INTO companies (name, domain, plan_type)
        VALUES ($1, $2, 'starter')
        ON CONFLICT (domain) DO UPDATE SET name = $1
        RETURNING id
      `;
      
      const domain = company_name.toLowerCase().replace(/\s+/g, '') + '.com';
      const companyResult = await pool.query(companyQuery, [company_name, domain]);
      company_id = companyResult.rows[0].id;
    }
    
    // Create user
    const userQuery = `
      INSERT INTO users (email, password_hash, first_name, last_name, company_id, role)
      VALUES ($1, $2, $3, $4, $5, 'admin')
      RETURNING id, email, first_name, last_name, company_id, role, created_at
    `;
    
    const userResult = await pool.query(userQuery, [
      email, password_hash, first_name, last_name, company_id
    ]);
    
    const user = userResult.rows[0];
    
    // Create user preferences
    const preferencesQuery = `
      INSERT INTO user_preferences (user_id, notification_settings, signal_filters, dashboard_settings)
      VALUES ($1, $2, $3, $4)
    `;
    
    const defaultPreferences = {
      notification_settings: {
        email: true,
        webhook: false,
        in_app: true,
        frequency: 'daily'
      },
      signal_filters: {
        priority_levels: [1, 2],
        categories: ['hiring', 'leadership']
      },
      dashboard_settings: {
        layout: 'grid',
        signals_per_page: 20
      }
    };
    
    await pool.query(preferencesQuery, [
      user.id,
      JSON.stringify(defaultPreferences.notification_settings),
      JSON.stringify(defaultPreferences.signal_filters),
      JSON.stringify(defaultPreferences.dashboard_settings)
    ]);
    
    // Generate JWT token
    const token = jwt.sign(
      { user_id: user.id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );
    
    res.status(201).json({
      user: {
        id: user.id,
        email: user.email,
        first_name: user.first_name,
        last_name: user.last_name,
        company_id: user.company_id,
        role: user.role
      },
      token
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Login user
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    
    // Get user
    const userQuery = `
      SELECT u.*, c.name as company_name, c.plan_type
      FROM users u
      LEFT JOIN companies c ON u.company_id = c.id
      WHERE u.email = $1 AND u.is_active = true
    `;
    
    const userResult = await pool.query(userQuery, [email]);
    
    if (userResult.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    
    const user = userResult.rows[0];
    
    // Verify password
    const isValidPassword = await bcrypt.compare(password, user.password_hash);
    
    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    
    // Generate JWT token
    const token = jwt.sign(
      { user_id: user.id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );
    
    res.json({
      user: {
        id: user.id,
        email: user.email,
        first_name: user.first_name,
        last_name: user.last_name,
        company_id: user.company_id,
        role: user.role,
        company_name: user.company_name,
        plan_type: user.plan_type
      },
      token
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get user profile
router.get('/profile', async (req, res) => {
  try {
    const { user_id } = req.query;
    
    if (!user_id) {
      return res.status(400).json({ error: 'user_id is required' });
    }
    
    const query = `
      SELECT 
        u.id,
        u.email,
        u.first_name,
        u.last_name,
        u.role,
        u.created_at,
        c.name as company_name,
        c.domain as company_domain,
        c.industry as company_industry,
        c.employee_size as company_employee_size,
        c.plan_type,
        up.notification_settings,
        up.signal_filters,
        up.dashboard_settings
      FROM users u
      LEFT JOIN companies c ON u.company_id = c.id
      LEFT JOIN user_preferences up ON u.id = up.user_id
      WHERE u.id = $1 AND u.is_active = true
    `;
    
    const result = await pool.query(query, [user_id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    const user = result.rows[0];
    
    // Parse JSON fields
    user.notification_settings = user.notification_settings || {};
    user.signal_filters = user.signal_filters || {};
    user.dashboard_settings = user.dashboard_settings || {};
    
    res.json(user);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update user profile
router.patch('/profile', async (req, res) => {
  try {
    const { user_id } = req.query;
    const { first_name, last_name, notification_settings, signal_filters, dashboard_settings } = req.body;
    
    if (!user_id) {
      return res.status(400).json({ error: 'user_id is required' });
    }
    
    const updates = [];
    const values = [];
    let paramIndex = 1;
    
    if (first_name !== undefined) {
      updates.push(`first_name = $${paramIndex++}`);
      values.push(first_name);
    }
    
    if (last_name !== undefined) {
      updates.push(`last_name = $${paramIndex++}`);
      values.push(last_name);
    }
    
    if (updates.length > 0) {
      updates.push(`updated_at = CURRENT_TIMESTAMP`);
      values.push(user_id);
      
      const userQuery = `
        UPDATE users 
        SET ${updates.join(', ')}
        WHERE id = $${paramIndex}
        RETURNING id, email, first_name, last_name, role
      `;
      
      await pool.query(userQuery, values);
    }
    
    // Update preferences if provided
    if (notification_settings !== undefined || signal_filters !== undefined || dashboard_settings !== undefined) {
      const prefUpdates = [];
      const prefValues = [user_id];
      let prefParamIndex = 2;
      
      if (notification_settings !== undefined) {
        prefUpdates.push(`notification_settings = $${prefParamIndex++}`);
        prefValues.push(JSON.stringify(notification_settings));
      }
      
      if (signal_filters !== undefined) {
        prefUpdates.push(`signal_filters = $${prefParamIndex++}`);
        prefValues.push(JSON.stringify(signal_filters));
      }
      
      if (dashboard_settings !== undefined) {
        prefUpdates.push(`dashboard_settings = $${prefParamIndex++}`);
        prefValues.push(JSON.stringify(dashboard_settings));
      }
      
      prefUpdates.push(`updated_at = CURRENT_TIMESTAMP`);
      
      const prefQuery = `
        UPDATE user_preferences 
        SET ${prefUpdates.join(', ')}
        WHERE user_id = $1
      `;
      
      await pool.query(prefQuery, prefValues);
    }
    
    // Get updated user data
    const userQuery = `
      SELECT 
        u.id,
        u.email,
        u.first_name,
        u.last_name,
        u.role,
        u.created_at,
        c.name as company_name,
        c.plan_type,
        up.notification_settings,
        up.signal_filters,
        up.dashboard_settings
      FROM users u
      LEFT JOIN companies c ON u.company_id = c.id
      LEFT JOIN user_preferences up ON u.id = up.user_id
      WHERE u.id = $1
    `;
    
    const result = await pool.query(userQuery, [user_id]);
    const user = result.rows[0];
    
    user.notification_settings = user.notification_settings || {};
    user.signal_filters = user.signal_filters || {};
    user.dashboard_settings = user.dashboard_settings || {};
    
    res.json(user);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Change password
router.post('/change-password', async (req, res) => {
  try {
    const { user_id, current_password, new_password } = req.body;
    
    if (!user_id || !current_password || !new_password) {
      return res.status(400).json({ error: 'user_id, current_password, and new_password are required' });
    }
    
    // Get current password hash
    const userQuery = 'SELECT password_hash FROM users WHERE id = $1 AND is_active = true';
    const userResult = await pool.query(userQuery, [user_id]);
    
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    const user = userResult.rows[0];
    
    // Verify current password
    const isValidPassword = await bcrypt.compare(current_password, user.password_hash);
    
    if (!isValidPassword) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }
    
    // Hash new password
    const saltRounds = 10;
    const newPasswordHash = await bcrypt.hash(new_password, saltRounds);
    
    // Update password
    const updateQuery = `
      UPDATE users 
      SET password_hash = $1, updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
    `;
    
    await pool.query(updateQuery, [newPasswordHash, user_id]);
    
    res.json({ message: 'Password changed successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get user statistics
router.get('/stats/dashboard', async (req, res) => {
  try {
    const { user_id } = req.query;
    
    if (!user_id) {
      return res.status(400).json({ error: 'user_id is required' });
    }
    
    // Get user's monitored companies count
    const companiesQuery = `
      SELECT COUNT(*) as total_monitored_companies
      FROM monitored_companies
      WHERE user_id = $1 AND is_active = true
    `;
    
    // Get signals count by priority
    const signalsQuery = `
      SELECT 
        s.priority_level,
        COUNT(*) as count
      FROM signals s
      JOIN monitored_companies mc ON s.monitored_company_id = mc.id
      WHERE mc.user_id = $1
        AND s.detected_at >= NOW() - INTERVAL '30 days'
      GROUP BY s.priority_level
    `;
    
    // Get recent activity
    const activityQuery = `
      SELECT 
        DATE(s.detected_at) as date,
        COUNT(*) as signal_count
      FROM signals s
      JOIN monitored_companies mc ON s.monitored_company_id = mc.id
      WHERE mc.user_id = $1
        AND s.detected_at >= NOW() - INTERVAL '7 days'
      GROUP BY DATE(s.detected_at)
      ORDER BY date DESC
    `;
    
    const [companiesResult, signalsResult, activityResult] = await Promise.all([
      pool.query(companiesQuery, [user_id]),
      pool.query(signalsQuery, [user_id]),
      pool.query(activityQuery, [user_id])
    ]);
    
    res.json({
      total_monitored_companies: parseInt(companiesResult.rows[0].total_monitored_companies),
      signals_by_priority: signalsResult.rows,
      recent_activity: activityResult.rows
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
