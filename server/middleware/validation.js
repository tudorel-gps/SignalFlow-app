const Joi = require('joi');

// User validation schemas
const userSchemas = {
  register: Joi.object({
    email: Joi.string().email().required(),
    password: Joi.string().min(8).required(),
    first_name: Joi.string().min(1).max(100).required(),
    last_name: Joi.string().min(1).max(100).required(),
    company_name: Joi.string().min(1).max(255).optional()
  }),

  login: Joi.object({
    email: Joi.string().email().required(),
    password: Joi.string().required()
  }),

  changePassword: Joi.object({
    current_password: Joi.string().required(),
    new_password: Joi.string().min(8).required()
  }),

  updateProfile: Joi.object({
    first_name: Joi.string().min(1).max(100).optional(),
    last_name: Joi.string().min(1).max(100).optional(),
    notification_settings: Joi.object().optional(),
    signal_filters: Joi.object().optional(),
    dashboard_settings: Joi.object().optional()
  })
};

// Company validation schemas
const companySchemas = {
  addMonitored: Joi.object({
    user_id: Joi.number().integer().required(),
    target_company_name: Joi.string().min(1).max(255).required(),
    target_domain: Joi.string().domain().optional(),
    industry: Joi.string().max(100).optional(),
    employee_size: Joi.string().valid('1-10', '11-50', '51-200', '201-500', '501-1000', '1000+').optional(),
    location: Joi.string().max(255).optional(),
    monitoring_keywords: Joi.array().items(Joi.string()).optional(),
    signal_preferences: Joi.object().optional()
  }),

  updateMonitored: Joi.object({
    target_company_name: Joi.string().min(1).max(255).optional(),
    target_domain: Joi.string().domain().optional(),
    industry: Joi.string().max(100).optional(),
    employee_size: Joi.string().valid('1-10', '11-50', '51-200', '201-500', '501-1000', '1000+').optional(),
    location: Joi.string().max(255).optional(),
    monitoring_keywords: Joi.array().items(Joi.string()).optional(),
    signal_preferences: Joi.object().optional(),
    is_active: Joi.boolean().optional()
  })
};

// Signal validation schemas
const signalSchemas = {
  updateStatus: Joi.object({
    status: Joi.string().valid('new', 'acknowledged', 'actioned', 'dismissed').required(),
    notes: Joi.string().max(1000).optional(),
    user_id: Joi.number().integer().required()
  })
};

// API key validation schemas
const apiKeySchemas = {
  create: Joi.object({
    name: Joi.string().min(1).max(100).required(),
    permissions: Joi.object().required(),
    expires_at: Joi.date().iso().optional()
  })
};

// Generic validation middleware
const validate = (schema, property = 'body') => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req[property]);
    
    if (error) {
      const errorMessage = error.details.map(detail => detail.message).join(', ');
      return res.status(400).json({
        error: 'Validation failed',
        details: errorMessage,
        fields: error.details.map(detail => ({
          field: detail.path.join('.'),
          message: detail.message
        }))
      });
    }
    
    req[property] = value; // Use validated values
    next();
  };
};

// Custom validation functions
const validatePagination = (req, res, next) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 20;
  
  if (page < 1) {
    return res.status(400).json({ error: 'Page must be greater than 0' });
  }
  
  if (limit < 1 || limit > 100) {
    return res.status(400).json({ error: 'Limit must be between 1 and 100' });
  }
  
  req.query.page = page;
  req.query.limit = limit;
  
  next();
};

const validateDateRange = (req, res, next) => {
  const { start_date, end_date } = req.query;
  
  if (start_date) {
    const startDate = new Date(start_date);
    if (isNaN(startDate.getTime())) {
      return res.status(400).json({ error: 'Invalid start_date format' });
    }
  }
  
  if (end_date) {
    const endDate = new Date(end_date);
    if (isNaN(endDate.getTime())) {
      return res.status(400).json({ error: 'Invalid end_date format' });
    }
  }
  
  if (start_date && end_date) {
    const startDate = new Date(start_date);
    const endDate = new Date(end_date);
    
    if (startDate > endDate) {
      return res.status(400).json({ error: 'start_date must be before end_date' });
    }
    
    // Limit date range to 1 year
    const maxRange = 365 * 24 * 60 * 60 * 1000; // 1 year in milliseconds
    if (endDate - startDate > maxRange) {
      return res.status(400).json({ error: 'Date range cannot exceed 1 year' });
    }
  }
  
  next();
};

const validateSignalFilters = (req, res, next) => {
  const { priority, status, category } = req.query;
  
  if (priority) {
    const validPriorities = [1, 2, 3];
    if (!validPriorities.includes(parseInt(priority))) {
      return res.status(400).json({ 
        error: 'Invalid priority. Must be 1 (high), 2 (medium), or 3 (low)' 
      });
    }
  }
  
  if (status) {
    const validStatuses = ['new', 'acknowledged', 'actioned', 'dismissed'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ 
        error: 'Invalid status. Must be one of: new, acknowledged, actioned, dismissed' 
      });
    }
  }
  
  if (category) {
    const validCategories = ['hiring', 'leadership', 'financial', 'technology'];
    if (!validCategories.includes(category)) {
      return res.status(400).json({ 
        error: 'Invalid category. Must be one of: hiring, leadership, financial, technology' 
      });
    }
  }
  
  next();
};

const validateMonitoredCompanyAccess = async (req, res, next) => {
  try {
    const { id } = req.params;
    const user = req.user;
    
    if (!user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    
    // Check if user has access to this monitored company
    const accessQuery = `
      SELECT mc.id
      FROM monitored_companies mc
      JOIN users u ON mc.user_id = u.id
      WHERE mc.id = $1 AND (u.id = $2 OR u.role = 'admin')
    `;
    
    const result = await pool.query(accessQuery, [id, user.id]);
    
    if (result.rows.length === 0) {
      return res.status(403).json({ error: 'Access to this monitored company not authorized' });
    }
    
    next();
  } catch (error) {
    console.error('Access validation error:', error);
    return res.status(500).json({ error: 'Access validation failed' });
  }
};

const validateSignalAccess = async (req, res, next) => {
  try {
    const { id } = req.params;
    const user = req.user;
    
    if (!user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    
    // Check if user has access to this signal
    const accessQuery = `
      SELECT s.id
      FROM signals s
      JOIN monitored_companies mc ON s.monitored_company_id = mc.id
      JOIN users u ON mc.user_id = u.id
      WHERE s.id = $1 AND (u.id = $2 OR u.role = 'admin')
    `;
    
    const result = await pool.query(accessQuery, [id, user.id]);
    
    if (result.rows.length === 0) {
      return res.status(403).json({ error: 'Access to this signal not authorized' });
    }
    
    next();
  } catch (error) {
    console.error('Signal access validation error:', error);
    return res.status(500).json({ error: 'Access validation failed' });
  }
};

const validateScrapingRequest = (req, res, next) => {
  const { domain } = req.body;
  
  if (!domain) {
    return res.status(400).json({ error: 'Domain is required for scraping' });
  }
  
  // Basic domain validation
  const domainRegex = /^[a-zA-Z0-9][a-zA-Z0-9-]{0,61}[a-zA-Z0-9](?:\.[a-zA-Z0-9][a-zA-Z0-9-]{0,61}[a-zA-Z0-9])*$/;
  
  if (!domainRegex.test(domain)) {
    return res.status(400).json({ error: 'Invalid domain format' });
  }
  
  next();
};

module.exports = {
  validate,
  userSchemas,
  companySchemas,
  signalSchemas,
  apiKeySchemas,
  validatePagination,
  validateDateRange,
  validateSignalFilters,
  validateMonitoredCompanyAccess,
  validateSignalAccess,
  validateScrapingRequest
};
