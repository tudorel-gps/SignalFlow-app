-- Sample data for SignalFlow development
-- Run this after schema.sql to populate with test data

-- Sample companies (B2B customers)
INSERT INTO companies (name, domain, industry, employee_size, revenue_range, plan_type) VALUES
('TechCorp Solutions', 'techcorp.com', 'Software', '201-500', '$10M-$50M', 'pro'),
('SalesPro Inc', 'salespro.com', 'Sales Tech', '51-200', '$1M-$10M', 'starter'),
('MarketingGrowth', 'marketinggrowth.com', 'Marketing', '11-50', '$1M-$10M', 'pro'),
('Enterprise Systems', 'enterprise.com', 'Enterprise Software', '1000+', '$100M+', 'enterprise');

-- Sample users
INSERT INTO users (email, password_hash, first_name, last_name, company_id, role) VALUES
('john@techcorp.com', '$2b$10$example_hash', 'John', 'Smith', 1, 'admin'),
('sarah@salespro.com', '$2b$10$example_hash', 'Sarah', 'Johnson', 2, 'admin'),
('mike@marketinggrowth.com', '$2b$10$example_hash', 'Mike', 'Wilson', 3, 'user'),
('lisa@enterprise.com', '$2b$10$example_hash', 'Lisa', 'Chen', 4, 'admin');

-- Sample monitored companies (target companies for signal detection)
INSERT INTO monitored_companies (company_id, user_id, target_company_name, target_domain, industry, employee_size, location, monitoring_keywords, signal_preferences) VALUES
(1, 1, 'Acme Corp', 'acme.com', 'SaaS', '201-500', 'San Francisco, CA', '["sales", "marketing", "revenue"]', '{"categories": ["hiring", "leadership"], "priority": [1, 2]}'),
(1, 1, 'Global Tech', 'globaltech.com', 'Technology', '1000+', 'New York, NY', '["enterprise", "software", "cloud"]', '{"categories": ["hiring", "financial", "technology"], "priority": [1, 2, 3]}'),
(2, 2, 'StartUp Inc', 'startup.com', 'Startup', '11-50', 'Austin, TX', '["growth", "scaling", "funding"]', '{"categories": ["hiring", "financial"], "priority": [1, 2]}'),
(3, 3, 'Big Company', 'bigcompany.com', 'Enterprise', '1000+', 'Chicago, IL', '["transformation", "digital"]', '{"categories": ["leadership", "technology"], "priority": [1, 2]}');

-- Sample job listings
INSERT INTO job_listings (external_id, source, title, company_name, company_domain, location, job_type, department, seniority_level, salary_min, salary_max, posted_date, description) VALUES
('linkedin_12345', 'linkedin', 'Sales Manager', 'Acme Corp', 'acme.com', 'San Francisco, CA', 'fulltime', 'sales', 'mid', 80000, 120000, '2024-01-15 10:00:00', 'Looking for experienced sales manager...'),
('indeed_67890', 'indeed', 'VP of Sales', 'Global Tech', 'globaltech.com', 'New York, NY', 'fulltime', 'sales', 'executive', 150000, 250000, '2024-01-14 09:30:00', 'Seeking VP of Sales to lead our growing team...'),
('glassdoor_11111', 'glassdoor', 'Marketing Director', 'StartUp Inc', 'startup.com', 'Austin, TX', 'fulltime', 'marketing', 'senior', 100000, 150000, '2024-01-13 14:00:00', 'Marketing Director needed for growth phase...'),
('ziprecruiter_22222', 'ziprecruiter', 'Software Engineer', 'Big Company', 'bigcompany.com', 'Chicago, IL', 'fulltime', 'engineering', 'mid', 90000, 140000, '2024-01-12 11:00:00', 'Senior Software Engineer position...');

-- Sample signals
INSERT INTO signals (monitored_company_id, signal_type_id, job_listing_id, title, description, confidence_score, priority_level, status, metadata) VALUES
(1, 2, 1, 'Sales Team Expansion', 'Acme Corp is hiring for sales roles', 0.85, 1, 'new', '{"job_count": 1, "timeframe": "7 days"}'),
(2, 1, 2, 'Executive Hire', 'Global Tech hired a new VP of Sales', 0.95, 1, 'new', '{"executive_level": "VP", "department": "sales"}'),
(3, 3, 3, 'Marketing Team Expansion', 'StartUp Inc expanding marketing team', 0.80, 2, 'new', '{"job_count": 1, "seniority": "director"}'),
(4, 7, 4, 'Engineering Team Expansion', 'Big Company hiring engineers', 0.75, 2, 'new', '{"job_count": 1, "department": "engineering"}');

-- Sample user preferences
INSERT INTO user_preferences (user_id, notification_settings, signal_filters, dashboard_settings) VALUES
(1, '{"email": true, "webhook": false, "in_app": true, "frequency": "daily"}', '{"priority_levels": [1, 2], "categories": ["hiring", "leadership"]}', '{"layout": "grid", "signals_per_page": 20}'),
(2, '{"email": true, "webhook": true, "in_app": true, "frequency": "realtime"}', '{"priority_levels": [1], "categories": ["hiring", "financial"]}', '{"layout": "list", "signals_per_page": 50}'),
(3, '{"email": false, "webhook": false, "in_app": true, "frequency": "weekly"}', '{"priority_levels": [1, 2, 3], "categories": ["all"]}', '{"layout": "cards", "signals_per_page": 10}'),
(4, '{"email": true, "webhook": true, "in_app": true, "frequency": "daily"}', '{"priority_levels": [1, 2], "categories": ["leadership", "technology"]}', '{"layout": "dashboard", "signals_per_page": 25}');

-- Sample notifications
INSERT INTO notifications (user_id, signal_id, type, title, message, status) VALUES
(1, 1, 'email', 'New Signal: Sales Team Expansion', 'Acme Corp is showing signs of sales team expansion', 'sent'),
(2, 2, 'email', 'High Priority Signal: Executive Hire', 'Global Tech has hired a new VP of Sales', 'sent'),
(3, 3, 'in_app', 'New Signal Detected', 'StartUp Inc is expanding their marketing team', 'pending'),
(4, 4, 'webhook', 'Engineering Hiring Signal', 'Big Company is hiring software engineers', 'pending');

-- Sample API keys
INSERT INTO api_keys (user_id, name, key_hash, permissions, is_active) VALUES
(1, 'Production API Key', '$2b$10$api_key_hash', '{"signals": ["read", "write"], "companies": ["read"]}', true),
(2, 'Integration Key', '$2b$10$integration_hash', '{"signals": ["read"], "webhooks": ["write"]}', true),
(4, 'Enterprise API', '$2b$10$enterprise_hash', '{"all": ["read", "write", "delete"]}', true);

-- Sample scraping logs
INSERT INTO scraping_logs (source, status, jobs_found, jobs_processed, duration_ms) VALUES
('linkedin', 'success', 150, 145, 45000),
('indeed', 'success', 200, 195, 38000),
('glassdoor', 'partial', 80, 75, 25000),
('ziprecruiter', 'failed', 0, 0, 15000);
