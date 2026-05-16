import axios, { AxiosInstance, AxiosResponse } from 'axios';
import { 
  User, 
  LoginRequest, 
  RegisterRequest, 
  AuthResponse,
  MonitoredCompany,
  Signal,
  SignalFilterOptions,
  PaginationResponse,
  SignalStats,
  CompanyStats,
  UserStats,
  SignalUpdateRequest,
  ScrapingLog
} from '../types';

class ApiService {
  private api: AxiosInstance;

  constructor() {
    this.api = axios.create({
      baseURL: process.env.REACT_APP_API_URL || 'http://localhost:3001',
      timeout: 10000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Request interceptor to add auth token
    this.api.interceptors.request.use(
      (config) => {
        const token = localStorage.getItem('signalflow_token');
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
      },
      (error) => {
        return Promise.reject(error);
      }
    );

    // Response interceptor to handle auth errors
    this.api.interceptors.response.use(
      (response) => response,
      (error) => {
        if (error.response?.status === 401) {
          localStorage.removeItem('signalflow_token');
          localStorage.removeItem('signalflow_user');
          window.location.href = '/login';
        }
        return Promise.reject(error);
      }
    );
  }

  // Authentication endpoints
  async login(credentials: LoginRequest): Promise<AuthResponse> {
    const response: AxiosResponse<AuthResponse> = await this.api.post('/api/users/login', credentials);
    return response.data;
  }

  async register(userData: RegisterRequest): Promise<AuthResponse> {
    const response: AxiosResponse<AuthResponse> = await this.api.post('/api/users/register', userData);
    return response.data;
  }

  async getUserProfile(userId: number): Promise<User> {
    const response: AxiosResponse<User> = await this.api.get(`/api/users/profile?user_id=${userId}`);
    return response.data;
  }

  async updateUserProfile(userId: number, updates: Partial<User>): Promise<User> {
    const response: AxiosResponse<User> = await this.api.patch('/api/users/profile', { user_id: userId, ...updates });
    return response.data;
  }

  async changePassword(userId: number, currentPassword: string, newPassword: string): Promise<void> {
    await this.api.post('/api/users/change-password', {
      user_id: userId,
      current_password: currentPassword,
      new_password: newPassword
    });
  }

  async getUserStats(userId: number): Promise<UserStats> {
    const response: AxiosResponse<UserStats> = await this.api.get(`/api/users/stats/dashboard?user_id=${userId}`);
    return response.data;
  }

  // Signals endpoints
  async getSignals(filters: SignalFilterOptions & { page?: number; limit?: number }): Promise<PaginationResponse<Signal>> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.append(key, value.toString());
      }
    });

    const response: AxiosResponse<PaginationResponse<Signal>> = await this.api.get(`/api/signals?${params}`);
    return response.data;
  }

  async getSignal(id: number): Promise<Signal & { history: any[] }> {
    const response: AxiosResponse<Signal & { history: any[] }> = await this.api.get(`/api/signals/${id}`);
    return response.data;
  }

  async updateSignalStatus(id: number, update: SignalUpdateRequest): Promise<Signal> {
    const response: AxiosResponse<Signal> = await this.api.patch(`/api/signals/${id}/status`, update);
    return response.data;
  }

  async getSignalStats(userId?: number, timeframeDays?: number): Promise<SignalStats> {
    const params = new URLSearchParams();
    if (userId) params.append('user_id', userId.toString());
    if (timeframeDays) params.append('timeframe_days', timeframeDays.toString());

    const response: AxiosResponse<SignalStats> = await this.api.get(`/api/signals/stats/dashboard?${params}`);
    return response.data;
  }

  async getSignalTypes(): Promise<any[]> {
    const response: AxiosResponse<any[]> = await this.api.get('/api/signals/types/list');
    return response.data;
  }

  // Companies endpoints
  async getMonitoredCompanies(filters: { user_id?: number; page?: number; limit?: number }): Promise<PaginationResponse<MonitoredCompany>> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.append(key, value.toString());
      }
    });

    const response: AxiosResponse<PaginationResponse<MonitoredCompany>> = await this.api.get(`/api/companies?${params}`);
    return response.data;
  }

  async getMonitoredCompany(id: number): Promise<MonitoredCompany & { recent_signals: Signal[]; recent_jobs: any[] }> {
    const response: AxiosResponse<MonitoredCompany & { recent_signals: Signal[]; recent_jobs: any[] }> = await this.api.get(`/api/companies/${id}`);
    return response.data;
  }

  async addMonitoredCompany(company: Omit<MonitoredCompany, 'id' | 'created_at' | 'updated_at' | 'signal_count' | 'last_signal_date'>): Promise<MonitoredCompany> {
    const response: AxiosResponse<MonitoredCompany> = await this.api.post('/api/companies', company);
    return response.data;
  }

  async updateMonitoredCompany(id: number, updates: Partial<MonitoredCompany>): Promise<MonitoredCompany> {
    const response: AxiosResponse<MonitoredCompany> = await this.api.patch(`/api/companies/${id}`, updates);
    return response.data;
  }

  async deleteMonitoredCompany(id: number): Promise<void> {
    await this.api.delete(`/api/companies/${id}`);
  }

  async getCompanyStats(userId?: number): Promise<CompanyStats> {
    const params = userId ? `?user_id=${userId}` : '';
    const response: AxiosResponse<CompanyStats> = await this.api.get(`/api/companies/stats/dashboard${params}`);
    return response.data;
  }

  // Scraping endpoints
  async getScrapingStatus(): Promise<any> {
    const response: AxiosResponse<any> = await this.api.get('/api/scraping/status');
    return response.data;
  }

  async triggerScraping(domain: string, companies?: any[]): Promise<void> {
    await this.api.post('/api/scraping/trigger', { domain, companies });
  }

  async getScrapingStats(): Promise<ScrapingLog[]> {
    const response: AxiosResponse<ScrapingLog[]> = await this.api.get('/api/scraping/stats');
    return response.data;
  }
}

export const apiService = new ApiService();
export default apiService;
