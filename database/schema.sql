-- SignalFlow Database Schema
-- B2B SaaS for monitoring job boards for Sales Signals

-- Users table for authentication and account management
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    company_id INTEGER REFERENCES companies(id),
    role VARCHAR(50) DEFAULT 'user', -- admin, user, viewer
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Companies table for B2B customers
CREATE TABLE companies (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    domain VARCHAR(255) UNIQUE,
    industry VARCHAR(100),
    employee_size VARCHAR(50), -- 1-10, 11-50, 51-200, 201-500, 501-1000, 1000+
    revenue_range VARCHAR(50),
    plan_type VARCHAR(50) DEFAULT 'starter', -- starter, pro, enterprise
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Monitored companies (target companies for signal detection)
CREATE TABLE monitored_companies (
    id SERIAL PRIMARY KEY,
    company_id INTEGER REFERENCES companies(id),
    user_id INTEGER REFERENCES users(id),
    target_company_name VARCHAR(255) NOT NULL,
    target_domain VARCHAR(255),
    industry VARCHAR(100),
    employee_size VARCHAR(50),
    location VARCHAR(255),
    is_active BOOLEAN DEFAULT true,
    monitoring_keywords JSONB, -- Array of keywords to track
    signal_preferences JSONB, -- Types of signals to monitor
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(company_id, user_id, target_domain)
);

-- Job listings scraped from various sources
CREATE TABLE job_listings (
    id SERIAL PRIMARY KEY,
    external_id VARCHAR(255) NOT NULL, -- Original job ID from source
    source VARCHAR(50) NOT NULL, -- linkedin, indeed, glassdoor, etc.
    title VARCHAR(255) NOT NULL,
    company_name VARCHAR(255) NOT NULL,
    company_domain VARCHAR(255),
    location VARCHAR(255),
    job_type VARCHAR(50), -- fulltime, parttime, contract, internship
    department VARCHAR(100), -- engineering, sales, marketing, etc.
    seniority_level VARCHAR(50), -- entry, mid, senior, executive
    salary_min INTEGER,
    salary_max INTEGER,
    salary_currency VARCHAR(3) DEFAULT 'USD',
    description TEXT,
    requirements TEXT,
    posted_date TIMESTAMP,
    application_url TEXT,
    is_active BOOLEAN DEFAULT true,
    scraped_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(external_id, source)
);

-- Signal types and categories
CREATE TABLE signal_types (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL,
    category VARCHAR(50) NOT NULL, -- hiring, leadership, financial, technology
    priority_level INTEGER DEFAULT 3, -- 1=high, 2=medium, 3=low
    description TEXT,
    detection_rules JSONB, -- Rules for detecting this signal type
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Detected signals
CREATE TABLE signals (
    id SERIAL PRIMARY KEY,
    monitored_company_id INTEGER REFERENCES monitored_companies(id),
    signal_type_id INTEGER REFERENCES signal_types(id),
    job_listing_id INTEGER REFERENCES job_listings(id),
    title VARCHAR(255) NOT NULL,
    description TEXT,
    confidence_score DECIMAL(3,2), -- 0.00 to 1.00
    priority_level INTEGER, -- 1=high, 2=medium, 3=low
    status VARCHAR(50) DEFAULT 'new', -- new, acknowledged, actioned, dismissed
    metadata JSONB, -- Additional signal data
    detected_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP, -- When signal becomes less relevant
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Signal history and tracking
CREATE TABLE signal_history (
    id SERIAL PRIMARY KEY,
    signal_id INTEGER REFERENCES signals(id),
    user_id INTEGER REFERENCES users(id),
    action VARCHAR(50) NOT NULL, -- viewed, acknowledged, actioned, dismissed
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- User preferences and settings
CREATE TABLE user_preferences (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    notification_settings JSONB, -- Email, webhook, in-app preferences
    signal_filters JSONB, -- Filter preferences for signal types
    dashboard_settings JSONB, -- Layout and display preferences
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Notifications and alerts
CREATE TABLE notifications (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    signal_id INTEGER REFERENCES signals(id),
    type VARCHAR(50) NOT NULL, -- email, webhook, in_app
    title VARCHAR(255) NOT NULL,
    message TEXT,
    status VARCHAR(50) DEFAULT 'pending', -- pending, sent, failed
    sent_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- API keys for integrations
CREATE TABLE api_keys (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    name VARCHAR(100) NOT NULL,
    key_hash VARCHAR(255) NOT NULL,
    permissions JSONB, -- What the key can access
    is_active BOOLEAN DEFAULT true,
    last_used TIMESTAMP,
    expires_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Scraping logs and monitoring
CREATE TABLE scraping_logs (
    id SERIAL PRIMARY KEY,
    source VARCHAR(50) NOT NULL,
    status VARCHAR(50) NOT NULL, -- success, failed, partial
    jobs_found INTEGER DEFAULT 0,
    jobs_processed INTEGER DEFAULT 0,
    errors JSONB,
    duration_ms INTEGER,
    scraped_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for performance
CREATE INDEX idx_job_listings_company_domain ON job_listings(company_domain);
CREATE INDEX idx_job_listings_posted_date ON job_listings(posted_date);
CREATE INDEX idx_job_listings_department ON job_listings(department);
CREATE INDEX idx_job_listings_seniority ON job_listings(seniority_level);
CREATE INDEX idx_signals_monitored_company ON signals(monitored_company_id);
CREATE INDEX idx_signals_detected_at ON signals(detected_at);
CREATE INDEX idx_signals_priority ON signals(priority_level);
CREATE INDEX idx_signals_status ON signals(status);
CREATE INDEX idx_notifications_user ON notifications(user_id);
CREATE INDEX idx_notifications_status ON notifications(status);

-- Create trigger for updating timestamps
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Apply timestamp triggers
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_companies_updated_at BEFORE UPDATE ON companies FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_monitored_companies_updated_at BEFORE UPDATE ON monitored_companies FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_job_listings_updated_at BEFORE UPDATE ON job_listings FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_signals_updated_at BEFORE UPDATE ON signals FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_user_preferences_updated_at BEFORE UPDATE ON user_preferences FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Insert default signal types
INSERT INTO signal_types (name, category, priority_level, description, detection_rules) VALUES
('Executive Hire', 'leadership', 1, 'New C-level or VP executive hired', '{"keywords": ["CEO", "CTO", "CFO", "VP", "Chief"], "seniority": "executive"}'),
('Sales Team Expansion', 'hiring', 1, 'Rapid hiring in sales department', '{"department": "sales", "min_hires": 5, "timeframe_days": 30}'),
('Marketing Team Expansion', 'hiring', 2, 'Rapid hiring in marketing department', '{"department": "marketing", "min_hires": 5, "timeframe_days": 30}'),
('Engineering Team Expansion', 'hiring', 2, 'Rapid hiring in engineering department', '{"department": "engineering", "min_hires": 10, "timeframe_days": 30}'),
('Funding Round', 'financial', 1, 'Company raised new funding', '{"keywords": ["series", "funding", "investment", "raise"]}'),
('Technology Adoption', 'technology', 2, 'Company adopting new technologies', '{"keywords": ["salesforce", "hubspot", "slack", "aws", "azure"]}'),
('Office Expansion', 'hiring', 3, 'Opening new office locations', '{"keywords": ["office", "location", "remote", "hybrid"]}'),
('Product Launch Hiring', 'hiring', 2, 'Hiring for new product initiatives', '{"keywords": ["product", "launch", "initiative", "new"]}');

-- Create sample data (for development)
-- This would be removed in production
