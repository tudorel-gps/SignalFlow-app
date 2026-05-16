import React, { useState } from 'react';

interface Job {
  id: string;
  title: string;
  company: string;
  location: string;
  salary: string;
  posted_date: string;
  description: string;
  shortDescription: string;
  link: string;
  source: string;
}

const LiveHunt: React.FC = () => {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchJobs = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const query = encodeURIComponent(searchTerm);
      const url = `http://localhost:5000/api/jobs?search=${query}`;
      const response = await fetch(url);

      if (response.ok) {
        const data = await response.json();


        const mappedJobs = data.map(item => {
          let jobTitle = item.title || '';
          let company = '';

          if (jobTitle.includes(':')) {
            const [rawCompany, ...titleParts] = jobTitle.split(':');
            company = rawCompany.trim();
            jobTitle = titleParts.join(':').trim();
          }

          if (!company) {
            company = item.author || item.creator || '';
          }

          if (!company) {
            company = 'Remote Company';
          }

          let location = 'Remote';
          if (Array.isArray(item.categories) && item.categories.length > 0) {
            const nonLocation = new Set(['remote', 'design', 'engineering', 'marketing', 'sales', 'full-time', 'part-time', 'contract', 'freelance', 'product', 'operations', 'support', 'management', 'finance']);
            const candidate = item.categories.find(cat => {
              if (typeof cat !== 'string') return false;
              const value = cat.trim();
              return value && !nonLocation.has(value.toLowerCase());
            });
            if (candidate) {
              location = candidate.trim();
            }
          }

          const rawText = (item.content || item.contentSnippet || item.description || '').toString();
          const salaryMatch = rawText.match(/(?:\$|€|USD|EUR)\s?[\d,.]+(?:\s*[-–]\s*(?:\$|€)?\s?[\d,.]+)?/gi);
          const salary = salaryMatch && salaryMatch.length > 0 ? salaryMatch[0] : 'Negotiable';

          return {
            title: jobTitle,
            company,
            location,
            salary,
            description: rawText,
            shortDescription: item.shortDescription || rawText.replace(/<[^>]*>/g, '').substring(0, 100) + '...',
            link: item.link || '',
            source: item.source || 'Unknown'
          };
        });

        setJobs(mappedJobs);
      } else {
        console.error(`❌ API returned status ${response.status}`);
        setError(`API error: ${response.status}`);
      }
    } catch (err) {
      console.error(`❌ Fetch error:`, err);
      setError('Connection error: Could not reach server');
    } finally {
      setIsLoading(false);
    }
  };

  const handleStartHunt = async () => {
    await fetchJobs();
  };

  const rowAnimationStyle = `
    .job-row {
      animation: fadeIn 0.28s ease both;
      transition: background-color 0.3s ease, transform 0.3s ease;
    }

    .job-row:hover {
      background-color: #252525;
      transform: translateY(-1px);
    }

    @keyframes fadeIn {
      from {
        opacity: 0;
        transform: translateY(6px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }
  `;

  return (
    <div style={{ backgroundColor: '#0f172a', minHeight: '100vh', color: 'white', padding: '20px' }}>
      <style>{rowAnimationStyle}</style>
      <h1 style={{ marginBottom: '2rem' }}>Live Job Hunt</h1>
      
      {/* Search form */}
      <div style={{ marginBottom: '2rem' }}>
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search for jobs (e.g. junior, react)..."
          style={{
            width: '300px',
            padding: '12px',
            marginRight: '10px',
            backgroundColor: '#111827',
            border: '1px solid #374151',
            borderRadius: '12px',
            color: 'white',
            fontSize: '16px'
          }}
        />
        <button
          onClick={handleStartHunt}
          disabled={isLoading}
          style={{
            padding: '12px 24px',
            backgroundColor: isLoading ? '#4b5563' : '#2563eb',
            color: 'white',
            border: 'none',
            borderRadius: '12px',
            cursor: isLoading ? 'not-allowed' : 'pointer',
            transition: 'background-color 0.2s ease',

            fontSize: '16px',
            fontWeight: 'bold'
          }}
          onMouseEnter={(e) => {
            if (!isLoading) {
              (e.currentTarget as HTMLButtonElement).style.backgroundColor = '#1d4ed8';
            }
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLButtonElement).style.backgroundColor = isLoading ? '#4b5563' : '#2563eb';
          }}
        >
          {isLoading ? 'Searching...' : 'Search Jobs'}
        </button>
        <div style={{ marginTop: '0.75rem', color: '#9ca3af', fontSize: '0.95rem' }}>
          Click search to find latest opportunities
        </div>
      </div>

      {/* Errors */}
      {error && (
        <div style={{
          backgroundColor: '#991b1b',
          color: '#fecaca',
          padding: '1rem',
          borderRadius: '8px',
          marginBottom: '2rem'
        }}>
          {error}
        </div>
      )}

      {/* Job table - only if jobs exist */}
      {jobs.length > 0 && (
        <div style={{ backgroundColor: '#1a1a1a', borderRadius: '8px', padding: '1rem' }}>
          <h2 style={{ marginBottom: '1rem' }}>Results ({jobs.length} jobs)</h2>
          
          <table style={{ width: '100%', borderCollapse: 'collapse', border: 'none' }}>
            <thead>
              <tr style={{ backgroundColor: '#374151' }}>
                <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid #4b5563', color: '#f3f4f6' }}>Job Title</th>
                <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid #4b5563', color: '#f3f4f6' }}>Company</th>
                <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid #4b5563', color: '#f3f4f6' }}>Category/Location</th>
                <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid #4b5563', color: '#f3f4f6' }}>Salary</th>
                <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid #4b5563', color: '#f3f4f6' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((job, index) => (
                <tr key={job.id} className="job-row" style={{ borderBottom: '1px solid #333' }}>
                  <td style={{ padding: '12px', color: '#f3f4f6' }}>
                    <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>{job.title}</div>
                    {job.description && (
                      <div style={{ fontSize: '12px', color: '#9ca3af' }}>
                        {job.shortDescription}
                      </div>
                    )}
                  </td>
                  <td style={{ padding: '12px', color: '#f3f4f6' }}>{job.company}</td>
                  <td style={{ padding: '12px' }}>
                    <span style={{
                      display: 'inline-block',
                      padding: '6px 10px',
                      borderRadius: '9999px',
                      backgroundColor: '#0f172a',
                      color: '#ffffff',
                      fontSize: '0.875rem',
                      border: '1px solid #1e3a8a'
                    }}>
                      {job.location} ({job.source})
                    </span>
                  </td>
                  <td style={{ padding: '12px', color: '#10b981', fontWeight: 'bold' }}>
                    {job.salary && job.salary.trim() ? job.salary : 'Check Website'}
                  </td>
                  <td style={{ padding: '12px' }}>
                    <a
                      href={job.link}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '8px 14px',
                        borderRadius: '9999px',
                        backgroundColor: '#2563eb',
                        color: '#fff',
                        textDecoration: 'none',
                        fontWeight: '600'
                      }}
                    >
                      Apply
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* No results */}
      {jobs.length === 0 && !isLoading && !error && (
        <div style={{ textAlign: 'center', padding: '3rem', color: '#9ca3af' }}>
          <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🔍</div>
          <h3 style={{ fontSize: '1.25rem', marginBottom: '0.5rem' }}>No jobs found for this keyword.</h3>
          <p>Try "Developer" or "Marketing".</p>
        </div>
      )}
    </div>
  );
};

export default LiveHunt;
