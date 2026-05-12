const express = require('express');
const bcrypt = require('bcrypt');
const path = require('path');
const fs = require('fs');
const { machineIdSync } = require('node-machine-id');
const SecureDatabase = require('../services/secureDatabase');

// Secure database setup
const dbPath = path.join(__dirname, '..', 'database', 'users.db');
const secureDB = new SecureDatabase(dbPath);
let db = null;

// Initialize secure database
secureDB.connect().then(() => {
  return secureDB.initialize();
}).then(() => {
  db = secureDB.getDatabase();
  console.log('Secure authentication system initialized');
}).catch(err => {
  console.error('Failed to initialize secure database:', err);
});


// Get current device ID
const getDeviceId = () => {
  try {
    const id = machineIdSync();
    // Create a more secure hash of the machine ID
    const crypto = require('crypto');
    return crypto.createHash('sha256').update(id).digest('hex');
  } catch (err) {
    console.error('Failed to get machine ID:', err);
    // Fallback to a unique identifier based on system info
    const crypto = require('crypto');
    const fallback = require('os').hostname() + require('os').platform() + Date.now();
    return crypto.createHash('sha256').update(fallback).digest('hex');
  }
};

// Check if any users exist
const hasUsers = () => {
  return new Promise((resolve, reject) => {
    db.get('SELECT COUNT(*) as count FROM users', (err, row) => {
      if (err) reject(err);
      else resolve(row.count > 0);
    });
  });
};

// Register regular user
const register = async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ success: false, error: 'Username and password required' });
    }

    if (username.length < 3) {
      return res.status(400).json({ success: false, error: 'Username must be at least 3 characters' });
    }

    if (password.length < 8) {
      return res.status(400).json({ success: false, error: 'Password must be at least 8 characters' });
    }

    if (!db) {
      return res.status(500).json({ success: false, error: 'Database not initialized' });
    }

    const deviceId = getDeviceId();
    const passwordHash = await bcrypt.hash(password, 10);

    db.run(
      'INSERT INTO users (username, password_hash, device_id, is_admin) VALUES (?, ?, ?, 0)',
      [username, passwordHash, deviceId],
      async function(err) {
        if (err) {
          if (err.code === 'SQLITE_CONSTRAINT') {
            return res.status(400).json({ success: false, error: 'Username already exists' });
          }
          return res.status(500).json({ success: false, error: 'Database error during registration' });
        }

        // Log security event
        await secureDB.logSecurityEvent(this.lastID, 'USER_REGISTER', `User account created: ${username}`, req);

        res.json({
          success: true,
          message: 'Account created successfully',
          user: { id: this.lastID, username, is_admin: false }
        });
      }
    );
  } catch (error) {
    console.error('Registration error:', error);
    await secureDB.logSecurityEvent(null, 'USER_REGISTER_ERROR', `Registration error: ${error.message}`, req);
    res.status(500).json({ success: false, error: 'System error during registration' });
  }
};

// Register admin user (only if no users exist)
const registerAdmin = async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ success: false, error: 'Username and password required' });
    }

    if (username.length < 3) {
      return res.status(400).json({ success: false, error: 'Username must be at least 3 characters' });
    }

    if (password.length < 8) {
      return res.status(400).json({ success: false, error: 'Password must be at least 8 characters' });
    }

    if (!db) {
      return res.status(500).json({ success: false, error: 'Database not initialized' });
    }

    const usersExist = await hasUsers();
    if (usersExist) {
      await secureDB.logSecurityEvent(null, 'ADMIN_REGISTER_BLOCKED', `Attempted admin registration: ${username}`, req);
      return res.status(403).json({ success: false, error: 'Administrator account already exists' });
    }

    const deviceId = getDeviceId();
    const passwordHash = await bcrypt.hash(password, 10);

    db.run(
      'INSERT INTO users (username, password_hash, device_id, is_admin) VALUES (?, ?, ?, 1)',
      [username, passwordHash, deviceId],
      async function(err) {
        if (err) {
          if (err.code === 'SQLITE_CONSTRAINT') {
            return res.status(400).json({ success: false, error: 'Username already exists' });
          }
          return res.status(500).json({ success: false, error: 'Database error during registration' });
        }

        // Log security event
        await secureDB.logSecurityEvent(this.lastID, 'ADMIN_REGISTER', `Admin account created: ${username}`, req);

        res.json({
          success: true,
          message: 'Administrator account created successfully',
          user: { id: this.lastID, username, is_admin: true }
        });
      }
    );
  } catch (error) {
    console.error('Registration error:', error);
    await secureDB.logSecurityEvent(null, 'ADMIN_REGISTER_ERROR', `Registration error: ${error.message}`, req);
    res.status(500).json({ success: false, error: 'System error during registration' });
  }
};

// Login user
const login = async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      await secureDB.logSecurityEvent(null, 'LOGIN_FAILED', 'Missing username or password', req);
      return res.status(400).json({ success: false, error: 'Username and password required' });
    }

    if (!db) {
      return res.status(500).json({ success: false, error: 'Database not initialized' });
    }

    const currentDeviceId = getDeviceId();

    db.get('SELECT * FROM users WHERE username = ?', [username], async (err, user) => {
      if (err) {
        await secureDB.logSecurityEvent(null, 'LOGIN_ERROR', `Database error for user: ${username}`, req);
        return res.status(500).json({ success: false, error: 'Authentication system error' });
      }

      if (!user) {
        await secureDB.logSecurityEvent(null, 'LOGIN_FAILED', `Invalid username: ${username}`, req);
        return res.status(401).json({ success: false, error: 'Invalid credentials' });
      }

      // Check if account is locked
      if (user.locked_until && new Date(user.locked_until) > new Date()) {
        await secureDB.logSecurityEvent(user.id, 'LOGIN_BLOCKED', `Account locked for user: ${username}`, req);
        return res.status(423).json({ success: false, error: 'Account temporarily locked due to failed login attempts' });
      }

      const isValidPassword = await bcrypt.compare(password, user.password_hash);
      if (!isValidPassword) {
        // Increment login attempts
        const newAttempts = (user.login_attempts || 0) + 1;
        const maxAttempts = 5;
        
        if (newAttempts >= maxAttempts) {
          const lockUntil = new Date(Date.now() + 30 * 60 * 1000); // Lock for 30 minutes
          db.run('UPDATE users SET login_attempts = ?, locked_until = ? WHERE id = ?', [newAttempts, lockUntil.toISOString(), user.id]);
          await secureDB.logSecurityEvent(user.id, 'ACCOUNT_LOCKED', `Account locked for user: ${username} after ${newAttempts} failed attempts`, req);
          return res.status(423).json({ success: false, error: 'Account locked due to multiple failed login attempts' });
        } else {
          db.run('UPDATE users SET login_attempts = ? WHERE id = ?', [newAttempts, user.id]);
        }
        
        await secureDB.logSecurityEvent(user.id, 'LOGIN_FAILED', `Invalid password for user: ${username}`, req);
        return res.status(401).json({ success: false, error: 'Invalid credentials' });
      }

      // Check device binding
      if (user.device_id && user.device_id !== currentDeviceId) {
        await secureDB.logSecurityEvent(user.id, 'DEVICE_MISMATCH', `Device mismatch for user: ${username}`, req);
        return res.status(403).json({
          success: false,
          error: 'License is active on another device. This installation is not authorized.'
        });
      }

      // Update device_id on first login and reset login attempts
      if (!user.device_id) {
        db.run('UPDATE users SET device_id = ?, login_attempts = 0, last_login = datetime("now") WHERE id = ?', [currentDeviceId, user.id]);
      } else {
        db.run('UPDATE users SET login_attempts = 0, last_login = datetime("now") WHERE id = ?', [user.id]);
      }

      // Log successful login
      await secureDB.logSecurityEvent(user.id, 'LOGIN_SUCCESS', `Successful login for user: ${username}`, req);

      // Set session
      req.session = { userId: user.id, username: user.username, is_admin: user.is_admin };

      res.json({
        success: true,
        user: {
          id: user.id,
          username: user.username,
          is_admin: user.is_admin
        }
      });
    });
  } catch (error) {
    console.error('Login error:', error);
    await secureDB.logSecurityEvent(null, 'LOGIN_ERROR', `Login error: ${error.message}`, req);
    res.status(500).json({ success: false, error: 'Authentication system error' });
  }
};

// Logout
const logout = (req, res) => {
  req.session = null;
  res.json({ success: true, message: 'Logged out' });
};

// Check if user is authenticated
const checkAuth = (req, res) => {
  if (req.session && req.session.userId) {
    res.json({
      success: true,
      user: {
        id: req.session.userId,
        username: req.session.username,
        is_admin: req.session.is_admin
      }
    });
  } else {
    res.status(401).json({ success: false, error: 'Not authenticated' });
  }
};

// Middleware to require authentication
const requireAuth = (req, res, next) => {
  if (req.session && req.session.userId) {
    next();
  } else {
    res.status(401).json({ success: false, error: 'Authentication required' });
  }
};

module.exports = {
  register,
  registerAdmin,
  login,
  logout,
  checkAuth,
  requireAuth
};