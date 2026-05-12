const ProxyManager = require('../services/proxyManager');
const proxyManager = new ProxyManager();

// Get proxy configuration
const getProxyConfig = (req, res) => {
  try {
    const config = {
      enabled: proxyManager.isEnabled(),
      proxies: proxyManager.getProxies(),
      count: proxyManager.getProxies().length
    };
    
    res.json({
      success: true,
      data: config
    });
  } catch (error) {
    console.error('Error getting proxy config:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve proxy configuration'
    });
  }
};

// Add a new proxy
const addProxy = (req, res) => {
  try {
    const { host, port, username, password, protocol } = req.body;

    if (!host || !port) {
      return res.status(400).json({
        success: false,
        error: 'Host and port are required'
      });
    }

    proxyManager.addProxy({
      host: host.trim(),
      port: port.toString().trim(),
      username: username ? username.trim() : '',
      password: password ? password.trim() : '',
      protocol: protocol || 'http'
    });

    res.json({
      success: true,
      message: 'Proxy added successfully',
      data: {
        proxies: proxyManager.getProxies(),
        count: proxyManager.getProxies().length
      }
    });
  } catch (error) {
    console.error('Error adding proxy:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to add proxy'
    });
  }
};

// Remove a proxy
const removeProxy = (req, res) => {
  try {
    const { index } = req.body;

    if (index === undefined || index === null) {
      return res.status(400).json({
        success: false,
        error: 'Proxy index is required'
      });
    }

    const success = proxyManager.removeProxy(parseInt(index));

    if (!success) {
      return res.status(404).json({
        success: false,
        error: 'Proxy not found at specified index'
      });
    }

    res.json({
      success: true,
      message: 'Proxy removed successfully',
      data: {
        proxies: proxyManager.getProxies(),
        count: proxyManager.getProxies().length
      }
    });
  } catch (error) {
    console.error('Error removing proxy:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to remove proxy'
    });
  }
};

// Enable/disable proxy rotation
const toggleProxyRotation = (req, res) => {
  try {
    const { enabled } = req.body;

    if (typeof enabled !== 'boolean') {
      return res.status(400).json({
        success: false,
        error: 'Enabled must be a boolean value'
      });
    }

    proxyManager.setEnabled(enabled);

    res.json({
      success: true,
      message: `Proxy rotation ${enabled ? 'enabled' : 'disabled'}`,
      data: {
        enabled: proxyManager.isEnabled(),
        proxies: proxyManager.getProxies(),
        count: proxyManager.getProxies().length
      }
    });
  } catch (error) {
    console.error('Error toggling proxy rotation:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to toggle proxy rotation'
    });
  }
};

// Test proxy connectivity
const testProxy = async (req, res) => {
  try {
    const { host, port, username, password, protocol } = req.body;

    if (!host || !port) {
      return res.status(400).json({
        success: false,
        error: 'Host and port are required'
      });
    }

    // Basic proxy format test
    const proxy = {
      host: host.trim(),
      port: port.toString().trim(),
      username: username ? username.trim() : '',
      password: password ? password.trim() : '',
      protocol: protocol || 'http'
    };

    const isValid = proxyManager.testProxy(proxy);

    // Note: A more comprehensive test would try to make an actual request
    // through the proxy, but for now we'll just validate the format
    res.json({
      success: true,
      message: isValid ? 'Proxy format is valid' : 'Invalid proxy format',
      data: {
        valid: isValid,
        proxy: {
          host: proxy.host,
          port: proxy.port,
          protocol: proxy.protocol,
          hasAuth: !!(proxy.username && proxy.password)
        }
      }
    });
  } catch (error) {
    console.error('Error testing proxy:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to test proxy'
    });
  }
};

// Get proxy usage statistics
const getProxyStats = (req, res) => {
  try {
    const proxies = proxyManager.getProxies();
    const stats = {
      total: proxies.length,
      enabled: proxyManager.isEnabled(),
      withAuth: proxies.filter(p => p.username && p.password).length,
      protocols: {
        http: proxies.filter(p => p.protocol === 'http').length,
        socks5: proxies.filter(p => p.protocol === 'socks5').length
      }
    };

    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    console.error('Error getting proxy stats:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve proxy statistics'
    });
  }
};

module.exports = {
  getProxyConfig,
  addProxy,
  removeProxy,
  toggleProxyRotation,
  testProxy,
  getProxyStats
};
