export interface User {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  role: 'admin' | 'user' | 'viewer';
  company_id?: number;
  company_name?: string;
  plan_type?: string;
}

export interface Company {
  id: number;
  name: string;
  domain?: string;
  industry?: string;
  employee_size?: string;
  revenue_range?: string;
  plan_type: string;
  is_active: boolean;
}

export interface MonitoredCompany {
  id: number;
  company_id: number;
  user_id: number;
  target_company_name: string;
  target_domain?: string;
  industry?: string;
  employee_size?: string;
  location?: string;
  is_active: boolean;
  monitoring_keywords: string[];
  signal_preferences: Record<string, any>;
  signal_count?: number;
  last_signal_date?: string;
  created_at: string;
  updated_at: string;
}

export interface JobListing {
  id: number;
  external_id: string;
  source: string;
  title: string;
  company_name: string;
  company_domain?: string;
  location?: string;
  job_type?: string;
  department?: string;
  seniority_level?: string;
  salary_min?: number;
  salary_max?: number;
  salary_currency?: string;
  description?: string;
  requirements?: string;
  posted_date?: string;
  application_url?: string;
  source_url?: string;
  is_active: boolean;
  scraped_at: string;
  updated_at: string;
}

export interface SignalType {
  id: number;
  name: string;
  category: 'hiring' | 'leadership' | 'financial' | 'technology';
  priority_level: number;
  description?: string;
  detection_rules: Record<string, any>;
  is_active: boolean;
}

export interface Signal {
  id: number;
  monitored_company_id: number;
  signal_type_id: number;
  job_listing_id?: number;
  title: string;
  description: string;
  confidence_score: number;
  priority_level: number;
  status: 'new' | 'acknowledged' | 'actioned' | 'dismissed';
  metadata: Record<string, any>;
  detected_at: string;
  expires_at?: string;
  created_at: string;
  updated_at: string;
  // Joined fields
  signal_type_name?: string;
  signal_category?: string;
  target_company_name?: string;
  target_domain?: string;
  user_email?: string;
  job_title?: string;
  job_company?: string;
}

export interface SignalHistory {
  id: number;
  signal_id: number;
  user_id: number;
  action: string;
  notes?: string;
  created_at: string;
}

export interface UserPreferences {
  id: number;
  user_id: number;
  notification_settings: {
    email: boolean;
    webhook: boolean;
    in_app: boolean;
    frequency: 'realtime' | 'daily' | 'weekly';
  };
  signal_filters: {
    priority_levels: number[];
    categories: string[];
  };
  dashboard_settings: {
    layout: 'grid' | 'list' | 'cards' | 'dashboard';
    signals_per_page: number;
  };
}

export interface Notification {
  id: number;
  user_id: number;
  signal_id?: number;
  type: 'email' | 'webhook' | 'in_app';
  title: string;
  message?: string;
  status: 'pending' | 'sent' | 'failed';
  sent_at?: string;
  created_at: string;
}

export interface ApiKey {
  id: number;
  user_id: number;
  name: string;
  key_hash: string;
  permissions: Record<string, string[]>;
  is_active: boolean;
  last_used?: string;
  expires_at?: string;
  created_at: string;
}

export interface ScrapingLog {
  id: number;
  source: string;
  status: 'success' | 'failed' | 'partial';
  jobs_found: number;
  jobs_processed: number;
  errors?: Record<string, any>;
  duration_ms: number;
  scraped_at: string;
}

export interface PaginationParams {
  page?: number;
  limit?: number;
}

export interface PaginationResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface SignalStats {
  priority: Array<{ priority_level: number; count: number }>;
  category: Array<{ category: string; count: number }>;
  status: Array<{ status: string; count: number }>;
  trend: Array<{ date: string; count: number }>;
}

export interface CompanyStats {
  total: number;
  active: number;
  with_recent_signals: number;
  industry_breakdown: Array<{ industry: string; count: number }>;
}

export interface UserStats {
  total_monitored_companies: number;
  signals_by_priority: Array<{ priority_level: number; count: number }>;
  recent_activity: Array<{ date: string; signal_count: number }>;
}

export interface ApiResponse<T = any> {
  data?: T;
  error?: string;
  message?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  first_name: string;
  last_name: string;
  company_name?: string;
}

export interface AuthResponse {
  user: User;
  token: string;
}

export interface SignalFilterOptions {
  priority?: number;
  status?: string;
  category?: string;
  user_id?: number;
}

export interface CompanyFilterOptions extends PaginationParams {
  user_id?: number;
}

export interface SignalUpdateRequest {
  status: Signal['status'];
  notes?: string;
  user_id: number;
}
