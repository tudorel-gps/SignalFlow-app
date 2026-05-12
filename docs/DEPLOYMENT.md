# SignalFlow Deployment Guide

## Overview

This guide covers deploying SignalFlow to production environments including cloud platforms, dedicated servers, and containerized deployments.

## Prerequisites

- Node.js 18+ 
- PostgreSQL 14+
- Python 3.10+
- Redis (for caching and job queues)
- Nginx (recommended for reverse proxy)
- SSL certificate

## Environment Setup

### 1. Server Preparation

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Node.js
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Install PostgreSQL
sudo apt install postgresql postgresql-contrib

# Install Redis
sudo apt install redis-server

# Install Nginx
sudo apt install nginx

# Install Python and pip
sudo apt install python3 python3-pip

# Install PM2 for process management
sudo npm install -g pm2
```

### 2. Database Setup

```bash
# Create database user
sudo -u postgres createuser --interactive signalflow_user

# Create database
sudo -u postgres createdb signalflow_prod

# Set password
sudo -u postgres psql -c "ALTER USER signalflow_user PASSWORD 'your_secure_password';"

# Grant privileges
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE signalflow_prod TO signalflow_user;"
```

### 3. Application Setup

```bash
# Clone repository
git clone https://github.com/your-org/signalflow.git
cd signalflow

# Install dependencies
npm run install:all

# Install Python dependencies
pip install python-jobspy

# Setup environment
cp .env.example .env.production
# Edit .env.production with production values

# Run database migrations
psql -h localhost -U signalflow_user -d signalflow_prod -f database/schema.sql
psql -h localhost -U signalflow_user -d signalflow_prod -f database/seeds.sql

# Build frontend
cd client
npm run build
cd ..
```

## Configuration

### Environment Variables

Create `.env.production`:

```bash
NODE_ENV=production
API_PORT=3001
DB_HOST=localhost
DB_PORT=5432
DB_NAME=signalflow_prod
DB_USER=signalflow_user
DB_PASSWORD=your_secure_password
JWT_SECRET=your_very_secure_jwt_secret_key_here
JWT_EXPIRES_IN=7d

# Email configuration
SMTP_HOST=smtp.your-provider.com
SMTP_PORT=587
SMTP_USER=your_email@your-domain.com
SMTP_PASSWORD=your_email_password

# Scraping configuration
SCRAPING_INTERVAL_MINUTES=30
MAX_CONCURRENT_SCRAPE=5
USER_AGENT=SignalFlow-Bot/1.0

# External services
BRIGHT_DATA_API_KEY=your_bright_data_key
LINKEDIN_COOKIE=your_linkedin_cookie

# Monitoring
ENABLE_LOGGING=true
LOG_LEVEL=info
```

### PM2 Configuration

Create `ecosystem.config.js`:

```javascript
module.exports = {
  apps: [{
    name: 'signalflow-api',
    script: 'server/index.js',
    instances: 'max',
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'production',
      PORT: 3001
    },
    error_file: './logs/err.log',
    out_file: './logs/out.log',
    log_file: './logs/combined.log',
    time: true,
    max_memory_restart: '1G',
    node_args: '--max-old-space-size=1024'
  }]
};
```

## Nginx Configuration

Create `/etc/nginx/sites-available/signalflow`:

```nginx
server {
    listen 80;
    server_name your-domain.com www.your-domain.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name your-domain.com www.your-domain.com;

    # SSL configuration
    ssl_certificate /etc/letsencrypt/live/your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/your-domain.com/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-RSA-AES256-GCM-SHA512:DHE-RSA-AES256-GCM-SHA512:ECDHE-RSA-AES256-GCM-SHA384:DHE-RSA-AES256-GCM-SHA384;
    ssl_prefer_server_ciphers off;

    # Security headers
    add_header X-Frame-Options DENY;
    add_header X-Content-Type-Options nosniff;
    add_header X-XSS-Protection "1; mode=block";
    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload";

    # Frontend static files
    location / {
        root /path/to/signalflow/client/build;
        index index.html index.htm;
        try_files $uri $uri/ /index.html;
    }

    # API proxy
    location /api/ {
        proxy_pass http://localhost:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 300s;
        proxy_connect_timeout 75s;
    }

    # Gzip compression
    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    gzip_proxied expired no-cache no-store private must-revalidate auth;
    gzip_types text/plain text/css text/xml text/javascript application/x-javascript application/xml+rss application/javascript;
}
```

Enable the site:

```bash
sudo ln -s /etc/nginx/sites-available/signalflow /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

## SSL Certificate Setup

```bash
# Install Certbot
sudo apt install certbot python3-certbot-nginx

# Obtain SSL certificate
sudo certbot --nginx -d your-domain.com -d www.your-domain.com

# Set up automatic renewal
sudo crontab -e
# Add: 0 12 * * * /usr/bin/certbot renew --quiet
```

## Deployment

### Start Application

```bash
# Create logs directory
mkdir -p logs

# Start with PM2
pm2 start ecosystem.config.js --env production

# Save PM2 configuration
pm2 save

# Setup PM2 startup
pm2 startup
sudo env PATH=$PATH:/usr/bin /usr/lib/node_modules/pm2/bin/pm2 startup systemd -u ubuntu --hp /home/ubuntu
```

### Monitor Application

```bash
# Monitor PM2 processes
pm2 monit

# View logs
pm2 logs

# Restart application
pm2 restart signalflow-api

# Check status
pm2 status
```

## Cloud Deployment Options

### AWS Deployment

#### Using EC2

1. Launch EC2 instance (t3.medium or larger)
2. Configure security groups (HTTP, HTTPS, SSH)
3. Follow the manual deployment steps above
4. Set up Elastic IP
5. Configure Route 53 for DNS

#### Using ECS

1. Create Dockerfile:
```dockerfile
FROM node:18-alpine

WORKDIR /app

# Install backend dependencies
COPY package*.json ./
RUN npm ci --only=production

# Install Python dependencies
RUN apk add python3 py3-pip
RUN pip3 install python-jobspy

# Copy application code
COPY . .

# Build frontend
WORKDIR /app/client
RUN npm ci
RUN npm run build

WORKDIR /app

# Create non-root user
RUN addgroup -g 1001 -S nodejs
RUN adduser -S nodejs -u 1001
USER nodejs

EXPOSE 3001

CMD ["node", "server/index.js"]
```

2. Create ECS task definition
3. Set up Application Load Balancer
4. Configure auto-scaling

### DigitalOcean Deployment

#### Using Droplet

1. Create Droplet (2GB RAM minimum)
2. Follow manual deployment steps
3. Configure DigitalOcean Load Balancer
4. Set up managed PostgreSQL

#### Using App Platform

1. Create app specification
2. Connect GitHub repository
3. Configure environment variables
4. Deploy automatically

### Google Cloud Platform

#### Using Compute Engine

1. Create VM instance
2. Follow manual deployment steps
3. Set up Cloud Load Balancing
4. Configure Cloud SQL for PostgreSQL

## Monitoring and Logging

### Application Monitoring

```bash
# Install monitoring tools
npm install -g pm2-logrotate
pm2 install pm2-server-monit

# Configure log rotation
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 30
pm2 set pm2-logrotate:compress true
```

### System Monitoring

```bash
# Install monitoring agents
# For Datadog
DD_API_KEY=your_api_key bash -c "$(curl -L https://raw.githubusercontent.com/DataDog/datadog-agent/master/cmd/agent/install_script.sh)"

# For New Relic
curl -Ls https://download.newrelic.com/install/newrelic-cli/scripts/install.sh | bash
```

### Health Checks

Add health check endpoint:

```javascript
// server/controllers/healthController.js
router.get('/health', async (req, res) => {
  try {
    // Check database connection
    await pool.query('SELECT 1');
    
    // Check Redis connection
    await redis.ping();
    
    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      version: require('../../package.json').version
    });
  } catch (error) {
    res.status(503).json({
      status: 'unhealthy',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});
```

## Backup Strategy

### Database Backups

```bash
# Create backup script
cat > backup.sh << 'EOF'
#!/bin/bash
DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR="/backups/signalflow"
DB_NAME="signalflow_prod"

# Create backup directory
mkdir -p $BACKUP_DIR

# Database backup
pg_dump -h localhost -U signalflow_user -d $DB_NAME > $BACKUP_DIR/db_backup_$DATE.sql

# Compress backup
gzip $BACKUP_DIR/db_backup_$DATE.sql

# Remove old backups (keep 30 days)
find $BACKUP_DIR -name "db_backup_*.sql.gz" -mtime +30 -delete

echo "Backup completed: $BACKUP_DIR/db_backup_$DATE.sql.gz"
EOF

chmod +x backup.sh

# Add to crontab (daily at 2 AM)
crontab -e
# Add: 0 2 * * * /path/to/signalflow/backup.sh
```

### Application Backups

```bash
# Backup application files
tar -czf signalflow_backup_$(date +%Y%m%d).tar.gz \
  --exclude=node_modules \
  --exclude=client/node_modules \
  --exclude=logs \
  .
```

## Security Considerations

### Firewall Configuration

```bash
# Configure UFW
sudo ufw allow ssh
sudo ufw allow 'Nginx Full'
sudo ufw enable
```

### Security Updates

```bash
# Set up automatic security updates
sudo apt install unattended-upgrades
sudo dpkg-reconfigure -plow unattended-upgrades
```

### Environment Security

- Use strong, unique passwords
- Rotate secrets regularly
- Use environment-specific keys
- Enable 2FA for all admin accounts
- Monitor access logs

## Troubleshooting

### Common Issues

1. **Database Connection Failed**
   - Check PostgreSQL status: `sudo systemctl status postgresql`
   - Verify credentials in .env file
   - Check firewall rules

2. **Application Won't Start**
   - Check logs: `pm2 logs`
   - Verify environment variables
   - Check port availability

3. **High Memory Usage**
   - Monitor with: `pm2 monit`
   - Adjust instance size
   - Optimize database queries

4. **Scraping Issues**
   - Check Python installation: `python3 --version`
   - Verify JobSpy installation: `pip show python-jobspy`
   - Check scraping logs

### Performance Optimization

1. **Database Optimization**
   - Add indexes for frequently queried columns
   - Use connection pooling
   - Optimize slow queries

2. **Application Optimization**
   - Enable caching with Redis
   - Use CDN for static assets
   - Implement rate limiting

3. **Infrastructure Optimization**
   - Use load balancer for scaling
   - Implement auto-scaling
   - Monitor resource usage

## Maintenance

### Regular Tasks

- Weekly: Review logs and metrics
- Monthly: Update dependencies
- Quarterly: Security audit
- Annually: Performance review

### Update Process

```bash
# Backup current version
pm2 stop signalflow-api
cp -r /path/to/signalflow /path/to/signalflow_backup

# Update code
git pull origin main
npm run install:all

# Run migrations (if any)
psql -h localhost -U signalflow_user -d signalflow_prod -f database/migrations.sql

# Restart application
pm2 start signalflow-api
```

## Support

For deployment support:
- Documentation: https://docs.signalflow.com
- Email: support@signalflow.com
- Status: https://status.signalflow.com
