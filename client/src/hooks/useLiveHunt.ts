import { useState, useEffect, useCallback } from 'react';

export const useLiveHunt = () => {
  const [status, setStatus] = useState<any>({ isRunning: false });
  const [results, setResults] = useState<any[]>(() => {
    // Load persisted jobs on initialization
    const saved = localStorage.getItem('huntResults');
    return saved ? JSON.parse(saved) : [];
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activityLogs, setActivityLogs] = useState<any[]>([]);
  const [filters, setFilters] = useState<any>({
    search: '',
    location: '',
    source: '',
    signal_type: '',
    is_remote: '',
    min_salary: '',
    max_salary: '',
    sort_by: 'confidence_score', // Default to money filter (confidence_score)
    sort_order: 'desc'
  });

  // Enhanced sort jobs function with confidence score priority
  const sortJobs = useCallback((jobs: any[], sortBy: string, sortOrder: string) => {
    return [...jobs].sort((a, b) => {
      // Special handling for confidence_score (Money Filter)
      if (sortBy === 'confidence_score') {
        const scoreA = a.confidence_score || 0;
        const scoreB = b.confidence_score || 0;
        return sortOrder === 'desc' ? scoreB - scoreA : scoreA - scoreB;
      }
      
      let aValue = a[sortBy] ?? '';
      let bValue = b[sortBy] ?? '';
      
      if (typeof aValue === 'string') {
        aValue = aValue.toLowerCase();
        bValue = bValue.toLowerCase();
      }
      
      let comparison = aValue < bValue ? -1 : aValue > bValue ? 1 : 0;
      return sortOrder === 'desc' ? comparison * -1 : comparison;
    });
  }, []);

  const fetchStatus = async () => {
    try {
      const response = await fetch('/api/hunt/status');
      if (response.ok) {
        const data = await response.json();
        if (data.success) setStatus(data.data);
      }
    } catch (_err) {
      setStatus({ isRunning: false, resultsCount: 0 });
    }
  };

  const fetchResults = useCallback(async () => {
    try {
      const queryParams = new URLSearchParams();
      queryParams.append('limit', '50');
      Object.keys(filters).forEach(key => {
        if (filters[key]) queryParams.append(key, filters[key]);
      });
      
      const response = await fetch(`/api/hunt/jobs?${queryParams.toString()}`);
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const data = await response.json();
      const jobs = data.data?.jobs || data.jobs || data.data || [];
      
      // Sort jobs with confidence score priority (Money Filter)
      const sortedJobs = sortJobs(jobs, filters.sort_by, filters.sort_order);
      setResults(sortedJobs);
      setError(null); // Clear any previous errors
      return sortedJobs;
    } catch (_err) {
      setError(null);
      setResults([]);
      return [];
    }
  }, [filters]);

  // --- MODIFICAREA PRINCIPALĂ AICI ---
  const startHunt = async (searchTerm: string, location: string) => {
    setIsLoading(true);
    setError(null);
    setActivityLogs([]);
    
    // Reset de siguranță
    const emergencyReset = setTimeout(() => {
      setIsLoading(false);
      setError(null);
    }, 45000);
    
    try {
      const response = await fetch('/api/scrape', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: searchTerm || '', location: location || '' }),
      });
      
      if (response.ok) {
        const data = await response.json();
        if (data.logs) {
          setActivityLogs(data.logs);
        }
        setStatus({ isRunning: true, resultsCount: results.length });
        await fetchResults();
        await fetchStatus();

        // Polling pentru rezultate
        let attempts = 0;
        const pollInterval = setInterval(async () => {
          attempts++;
          try {
            const jobs = await fetchResults();
            await fetchStatus();

            if (jobs.length > 0 || attempts >= 15) {
              clearInterval(pollInterval);
              clearTimeout(emergencyReset);
              setIsLoading(false);
            }
          } catch (_pollError) {
            clearInterval(pollInterval);
            clearTimeout(emergencyReset);
            setError(null);
            setStatus({ isRunning: false, resultsCount: 0 });
            setIsLoading(false);
          }
        }, 3000);
      } else {
        clearTimeout(emergencyReset);
        setError(null);
        setStatus({ isRunning: false, resultsCount: 0 });
        setIsLoading(false);
      }
    } catch (_err) {
      clearTimeout(emergencyReset);
      setError(null);
      setStatus({ isRunning: false, resultsCount: 0 });
      setIsLoading(false);
    }
  };

  const clearResults = async () => {
    try {
      await fetch('/api/hunt/clear', { method: 'POST' });
      setResults([]);
      setStatus(null);
      localStorage.removeItem('huntResults'); // Clear persisted data
    } catch (err) {
      setResults([]);
      localStorage.removeItem('huntResults');
    }
  };

  // Persist results to localStorage whenever they change
  useEffect(() => {
    if (results.length > 0) {
      localStorage.setItem('huntResults', JSON.stringify(results));
    }
  }, [results]);

  useEffect(() => {
    fetchStatus();
    fetchResults();
  }, [fetchResults]);

  return {
    status,
    results,
    isLoading,
    error,
    activityLogs,
    filters,
    startHunt,
    clearResults,
    updateFilters: (newFilters: any) => setFilters((p: any) => ({ ...p, ...newFilters })),
    clearFilters: () => setFilters({
      search: '', location: '', source: '', signal_type: '', is_remote: '',
      min_salary: '', max_salary: '', sort_by: 'detected_at', sort_order: 'desc'
    }),
    refetch: () => { fetchStatus(); fetchResults(); }
  };
};