const fs = require('fs');
const path = require('path');

class ProxyManager {
  constructor() {
    this.proxies = [];
    this.currentIndex = 0;
    this.proxyConfigPath = path.join(__dirname, '..', 'database', 'proxy-config.json');
    this.loadProxies();
  }

  loadProxies() {
    try {
      if (fs.existsSync(this.proxyConfigPath)) {
        const config = JSON.parse(fs.readFileSync(this.proxyConfigPath, 'utf8'));
        this.proxies = config.proxies || [];
        console.log(`--- PROXY MANAGER --- Loaded ${this.proxies.length} proxies from config`);
      } else {
        // Create default config file
        this.createDefaultConfig();
        console.log('--- PROXY MANAGER --- Created default proxy configuration file');
      }
    } catch (error) {
      console.error('--- PROXY MANAGER --- Error loading proxy config:', error);
      this.proxies = [];
    }
  }

  createDefaultConfig() {
    const defaultConfig = {
      enabled: false,
      rotationStrategy: 'round-robin', // 'round-robin' or 'random'
      proxies: [
        // Example proxy format - users should replace these with their actual proxies
        // {
        //   host: '127.0.0.1',
        //   port: '8080',
        //   username: '',
        //   password: '',
        //   protocol: 'http' // 'http' or 'socks5'
        // }
      ]
    };
    
    fs.writeFileSync(this.proxyConfigPath, JSON.stringify(defaultConfig, null, 2));
  }

  saveProxies() {
    try {
      const config = {
        enabled: this.isEnabled(),
        rotationStrategy: 'round-robin',
        proxies: this.proxies
      };
      fs.writeFileSync(this.proxyConfigPath, JSON.stringify(config, null, 2));
    } catch (error) {
      console.error('--- PROXY MANAGER --- Error saving proxy config:', error);
    }
  }

  addProxy(proxy) {
    // Validate proxy format
    if (!proxy.host || !proxy.port) {
      throw new Error('Proxy must have host and port');
    }

    const newProxy = {
      host: proxy.host,
      port: proxy.port,
      username: proxy.username || '',
      password: proxy.password || '',
      protocol: proxy.protocol || 'http'
    };

    this.proxies.push(newProxy);
    this.saveProxies();
    console.log(`--- PROXY MANAGER --- Added proxy: ${newProxy.host}:${newProxy.port}`);
  }

  removeProxy(index) {
    if (index >= 0 && index < this.proxies.length) {
      const removed = this.proxies.splice(index, 1);
      this.saveProxies();
      console.log(`--- PROXY MANAGER --- Removed proxy: ${removed[0].host}:${removed[0].port}`);
      return true;
    }
    return false;
  }

  getProxies() {
    return [...this.proxies];
  }

  isEnabled() {
    try {
      if (fs.existsSync(this.proxyConfigPath)) {
        const config = JSON.parse(fs.readFileSync(this.proxyConfigPath, 'utf8'));
        return config.enabled === true;
      }
    } catch (error) {
      console.error('--- PROXY MANAGER --- Error checking proxy status:', error);
    }
    return false;
  }

  setEnabled(enabled) {
    try {
      let config = { enabled: false, rotationStrategy: 'round-robin', proxies: [] };
      
      if (fs.existsSync(this.proxyConfigPath)) {
        config = JSON.parse(fs.readFileSync(this.proxyConfigPath, 'utf8'));
      }
      
      config.enabled = enabled;
      fs.writeFileSync(this.proxyConfigPath, JSON.stringify(config, null, 2));
      console.log(`--- PROXY MANAGER --- Proxy rotation ${enabled ? 'enabled' : 'disabled'}`);
    } catch (error) {
      console.error('--- PROXY MANAGER --- Error setting proxy status:', error);
    }
  }

  getNextProxy() {
    if (!this.isEnabled() || this.proxies.length === 0) {
      return null;
    }

    let proxy;
    try {
      const config = JSON.parse(fs.readFileSync(this.proxyConfigPath, 'utf8'));
      const strategy = config.rotationStrategy || 'round-robin';

      if (strategy === 'random') {
        proxy = this.proxies[Math.floor(Math.random() * this.proxies.length)];
      } else {
        // Round-robin
        proxy = this.proxies[this.currentIndex];
        this.currentIndex = (this.currentIndex + 1) % this.proxies.length;
      }
    } catch (error) {
      console.error('--- PROXY MANAGER --- Error getting proxy:', error);
      return null;
    }

    if (proxy) {
      console.log(`--- PROXY MANAGER --- Using proxy: ${proxy.host}:${proxy.port}`);
    }

    return proxy;
  }

  getProxyArgs(proxy) {
    if (!proxy) return [];

    const args = [];
    
    if (proxy.protocol === 'socks5') {
      args.push(`--proxy-server=socks5://${proxy.host}:${proxy.port}`);
    } else {
      args.push(`--proxy-server=http://${proxy.host}:${proxy.port}`);
    }

    return args;
  }

  testProxy(proxy) {
    // This would be a more comprehensive proxy test
    // For now, just validate the format
    return proxy && proxy.host && proxy.port;
  }

  getProxyForPuppeteer() {
    const proxy = this.getNextProxy();
    if (!proxy) return null;

    return {
      host: proxy.host,
      port: proxy.port,
      username: proxy.username || undefined,
      password: proxy.password || undefined
    };
  }
}

module.exports = ProxyManager;
