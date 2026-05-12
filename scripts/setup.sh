#!/bin/bash

# SignalFlow Setup Script
echo "🚀 Setting up SignalFlow B2B SaaS Application..."

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js first."
    exit 1
fi

# Check if Python is installed
if ! command -v python &> /dev/null; then
    echo "❌ Python is not installed. Please install Python first."
    exit 1
fi

# Check if PostgreSQL is installed
if ! command -v psql &> /dev/null; then
    echo "❌ PostgreSQL is not installed. Please install PostgreSQL first."
    exit 1
fi

echo "✅ Prerequisites check passed"

# Install backend dependencies
echo "📦 Installing backend dependencies..."
npm install

# Install frontend dependencies
echo "📦 Installing frontend dependencies..."
cd client
npm install
cd ..

# Install Python dependencies for JobSpy
echo "📦 Installing Python dependencies..."
pip install python-jobspy

# Create environment file
echo "⚙️ Creating environment configuration..."
if [ ! -f .env ]; then
    cp .env.example .env
    echo "📝 Please update .env file with your configuration:"
    echo "   - Database credentials"
    echo "   - JWT secret"
    echo "   - Email configuration"
    echo "   - Job scraping settings"
fi

# Create database
echo "🗄️ Setting up database..."
echo "Please run the following commands manually:"
echo "1. createdb signalflow"
echo "2. psql -d signalflow -f database/schema.sql"
echo "3. psql -d signalflow -f database/seeds.sql"

# Create temp directory for scraping
mkdir -p server/temp

echo "✅ Setup completed successfully!"
echo ""
echo "🎯 Next steps:"
echo "1. Update .env file with your configuration"
echo "2. Set up PostgreSQL database"
echo "3. Run 'npm run dev' to start development servers"
echo "4. Visit http://localhost:3000 to access the application"
echo ""
echo "📚 Documentation available in README.md"
