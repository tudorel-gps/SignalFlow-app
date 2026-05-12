const jwt = require('jsonwebtoken');
const { pool } = require('../index');

// Authentication middleware
const authenticateToken = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

    if (!token) {
      return res.status(401).json({ error: 'Access token required' });
    }

    // Verify JWT token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Get user from database
    const userQuery = `
      SELECT u.id, u.email, u.first_name, u.last_name, u.role, u.company_id, u.is_active,
             c.name as company_name, c.plan_type, c.is_active as company_active
      FROM users u
      LEFT JOIN companies c ON u.company_id = c.id
      WHERE u.id = $1
    `;
    
    const userResult = await pool.query(userQuery, [decoded.user_id]);
    
    if (userResult.rows.length === 0) {
      return res.status(401).json({ error: 'User not found' });
    }

    const user = userResult.rows[0];
    
    // Check if user and company are active
    if (!user.is_active || (user.company_id && !user.company_active)) {
      return res.status(403).json({ error: 'Account is not active' });
    }

    // Add user info to request object
    req.user = {
      id: user.id,
      email: user.email,
      first_name: user.first_name,
      last_name: user.last_name,
      role: user.role,
      company_id: user.company_id,
      company_name: user.company_name,
      plan_type: user.plan_type
    };

    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ error: 'Invalid token' });
    } else if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired' });
    } else {
      console.error('Authentication error:', error);
      return res.status(500).json({ error: 'Authentication failed' });
    }
  }
};

// Role-based access control middleware
const requireRole = (roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    if (!Array.isArray(roles)) {
      roles = [roles];
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    next();
  };
};

// Company-based access control middleware
const requireCompanyAccess = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    // Admin can access all companies
    if (req.user.role === 'admin') {
      return next();
    }

    // For non-admin users, check if they have access to the requested company
    const { company_id } = req.params;
    const { user_id } = req.query;

    if (company_id) {
      // Check if user belongs to the company
      const companyQuery = `
        SELECT company_id FROM users 
        WHERE id = $1 AND company_id = $2 AND is_active = true
      `;
      
      const companyResult = await pool.query(companyQuery, [req.user.id, company_id]);
      
      if (companyResult.rows.length === 0) {
        return res.status(403).json({ error: 'Access to this company not authorized' });
      }
    } else if (user_id && user_id !== req.user.id.toString()) {
      // Non-admin users can only access their own data
      return res.status(403).json({ error: 'Can only access your own data' });
    }

    next();
  } catch (error) {
    console.error('Company access error:', error);
    return res.status(500).json({ error: 'Access verification failed' });
  }
};

// Plan-based feature access middleware
const requirePlan = (requiredPlans) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    if (!Array.isArray(requiredPlans)) {
      requiredPlans = [requiredPlans];
    }

    if (!requiredPlans.includes(req.user.plan_type)) {
      return res.status(403).json({ 
        error: 'This feature requires a higher plan',
        required_plans: requiredPlans,
        current_plan: req.user.plan_type
      });
    }

    next();
  };
};

// Rate limiting middleware (simple implementation)
const rateLimit = (maxRequests = 100, windowMs = 15 * 60 * 1000) => {
  const requests = new Map();

  return (req, res, next) => {
    const key = req.user ? `user_${req.user.id}` : `ip_${req.ip}`;
    const now = Date.now();
    const windowStart = now - windowMs;

    // Clean up old entries
    if (requests.has(key)) {
      const userRequests = requests.get(key).filter(time => time > windowStart);
      requests.set(key, userRequests);
    } else {
      requests.set(key, []);
    }

    // Check rate limit
    const userRequests = requests.get(key);
    if (userRequests.length >= maxRequests) {
      return res.status(429).json({
        error: 'Too many requests',
        retry_after: Math.ceil(windowMs / 1000)
      });
    }

    // Add current request
    userRequests.push(now);
    requests.set(key, userRequests);

    next();
  };
};

// API key authentication middleware
const authenticateApiKey = async (req, res, next) => {
  try {
    const apiKey = req.headers['x-api-key'];
    
    if (!apiKey) {
      return res.status(401).json({ error: 'API key required' });
    }

    // Hash the provided API key to compare with stored hash
    const crypto = require('crypto');
    const keyHash = crypto.createHash('sha256').update(apiKey).digest('hex');

    // Find API key in database
    const keyQuery = `
      SELECT ak.*, u.id as user_id, u.email, u.company_id, u.role, u.is_active,
             c.name as company_name, c.plan_type
      FROM api_keys ak
      JOIN users u ON ak.user_id = u.id
      LEFT JOIN companies c ON u.company_id = c.id
      WHERE ak.key_hash = $1 AND ak.is_active = true AND u.is_active = true
    `;
    
    const keyResult = await pool.query(keyQuery, [keyHash]);
    
    if (keyResult.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid API key' });
    }

    const apiKeyData = keyResult.rows[0];
    
    // Check if API key has expired
    if (apiKeyData.expires_at && new Date(apiKeyData.expires_at) < new Date()) {
      return res.status(401).json({ error: 'API key expired' });
    }

    // Update last used timestamp
    await pool.query(
      'UPDATE api_keys SET last_used = CURRENT_TIMESTAMP WHERE id = $1',
      [apiKeyData.id]
    );

    // Add user and API key info to request
    req.user = {
      id: apiKeyData.user_id,
      email: apiKeyData.email,
      company_id: apiKeyData.company_id,
      company_name: apiKeyData.company_name,
      role: apiKeyData.role,
      plan_type: apiKeyData.plan_type
    };
    
    req.apiKey = {
      id: apiKeyData.id,
      name: apiKeyData.name,
      permissions: apiKeyData.permissions
    };

    next();
  } catch (error) {
    console.error('API key authentication error:', error);
    return res.status(500).json({ error: 'API key authentication failed' });
  }
};

// Check API key permissions
const requireApiKeyPermission = (permission) => {
  return (req, res, next) => {
    if (!req.apiKey) {
      return res.status(401).json({ error: 'API key authentication required' });
    }

    const permissions = req.apiKey.permissions || {};
    
    if (permissions.all && permissions.all.includes(permission)) {
      return next();
    }

    // Check specific resource permissions
    for (const [resource, perms] of Object.entries(permissions)) {
      if (perms && perms.includes(permission)) {
        return next();
      }
    }

    return res.status(403).json({ 
      error: 'API key does not have permission for this action',
      required_permission: permission
    });
  };
};

module.exports = {
  authenticateToken,
  requireRole,
  requireCompanyAccess,
  requirePlan,
  rateLimit,
  authenticateApiKey,
  requireApiKeyPermission
};
