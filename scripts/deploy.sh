#!/bin/bash

# SignalFlow Deployment Script
echo "🚀 Deploying SignalFlow B2B SaaS Application..."

# Build frontend
echo "🔨 Building frontend..."
cd client
npm run build
cd ..

# Check if build was successful
if [ ! -d "client/build" ]; then
    echo "❌ Frontend build failed"
    exit 1
fi

# Production environment setup
echo "⚙️ Setting up production environment..."

# Create production environment file
if [ ! -f .env.production ]; then
    echo "📝 Creating production environment file..."
    cat > .env.production << EOF
# Production Configuration
NODE_ENV=production
API_PORT=3001
DB_HOST=your_production_db_host
DB_PORT=5432
DB_NAME=signalflow_prod
DB_USER=signalflow_user
DB_PASSWORD=your_production_password
JWT_SECRET=your_production_jwt_secret
JWT_EXPIRES_IN=7d
SMTP_HOST=your_smtp_host
SMTP_PORT=587
SMTP_USER=your_smtp_user
SMTP_PASSWORD=your_smtp_password
SCRAPING_INTERVAL_MINUTES=30
MAX_CONCURRENT_SCRAPE=5
ENABLE_LOGGING=true
LOG_LEVEL=info
EOF
    echo "📝 Please update .env.production with your production settings"
fi

# Database migration
echo "🗄️ Running database migrations..."
echo "Please run: psql -h \$DB_HOST -U \$DB_USER -d \$DB_NAME -f database/schema.sql"

# Install PM2 for process management
if ! command -v pm2 &> /dev/null; then
    echo "📦 Installing PM2..."
    npm install -g pm2
fi

# Create PM2 configuration
echo "⚙️ Creating PM2 configuration..."
cat > ecosystem.config.js << EOF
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
    time: true
  }]
};
EOF

# Create logs directory
mkdir -p logs

# Start application with PM2
echo "🚀 Starting SignalFlow with PM2..."
pm2 start ecosystem.config.js --env production

# Save PM2 configuration
pm2 save

# Setup PM2 startup script
echo "🔧 Setting up PM2 startup..."
pm2 startup

echo "✅ Deployment completed!"
echo ""
echo "🎯 Next steps:"
echo "1. Update .env.production with your production settings"
echo "2. Set up production database"
echo "3. Configure your web server (Nginx/Apache) to proxy to port 3001"
echo "4. Set up SSL certificate"
echo "5. Configure domain and DNS"
echo ""
echo "📊 Monitor your application with: pm2 monit"
echo "📋 View logs with: pm2 logs"
echo "🔄 Restart with: pm2 restart signalflow-api"
