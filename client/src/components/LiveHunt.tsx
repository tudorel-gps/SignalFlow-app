import React, { useState } from 'react';

interface Job {
  id: string;
  title: string;
  company: string;
  location: string;
  salary: string;
  posted_date: string;
  description: string;
}

const LiveHunt: React.FC = () => {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleStartHunt = async () => {
    setIsLoading(true);
    setError(null);
    
    try {
      const response = await fetch('/api/scrape', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ searchTerm }),
        credentials: 'include'
      });

      if (response.ok) {
        const data = await response.json();
        
        // Debug: Vezi ce primim în frontend
        console.log('Date primite de frontend:', data.jobs);
        
        if (data.success && data.jobs) {
          setJobs(data.jobs);
          console.log(`Am primit ${data.jobs.length} joburi`);
        }
      } else {
        setError('Failed to fetch jobs');
      }
    } catch (err) {
      console.error('Eroare:', err);
      setError('Connection error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div style={{ backgroundColor: '#0f172a', minHeight: '100vh', color: 'white', padding: '20px' }}>
      <h1 style={{ marginBottom: '2rem' }}>Live Job Hunt</h1>
      
      {/* Formular simplu */}
      <div style={{ marginBottom: '2rem' }}>
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Introdu termen de căutare (ex: junior, react, etc.)"
          style={{
            width: '300px',
            padding: '12px',
            marginRight: '10px',
            backgroundColor: '#1a1a1a',
            border: '1px solid #4b5563',
            borderRadius: '6px',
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
            borderRadius: '6px',
            cursor: isLoading ? 'not-allowed' : 'pointer',
            fontSize: '16px',
            fontWeight: 'bold'
          }}
        >
          {isLoading ? 'Caut...' : 'Start Hunt'}
        </button>
      </div>

      {/* Erori */}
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

      {/* Tabel joburi - doar dacă avem joburi */}
      {jobs.length > 0 && (
        <div style={{ backgroundColor: '#1a1a1a', borderRadius: '8px', padding: '1rem' }}>
          <h2 style={{ marginBottom: '1rem' }}>Rezultate ({jobs.length} joburi)</h2>
          
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ backgroundColor: '#374151' }}>
                <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid #4b5563', color: '#f3f4f6' }}>Titlu</th>
                <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid #4b5563', color: '#f3f4f6' }}>Companie</th>
                <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid #4b5563', color: '#f3f4f6' }}>Locație</th>
                <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid #4b5563', color: '#f3f4f6' }}>Salariu</th>
              </tr>
            </thead>
            <tbody>
              {{jobs.map((job) => (
                <tr key={job.id} style={{ borderBottom: '1px solid #333' }}>
                  <td style={{ padding: '12px', color: '#f3f4f6' }}>
                    <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>{job.title}</div>
                    {job.description && (
                      <div style={{ fontSize: '12px', color: '#9ca3af' }}>
                        {job.description.length > 100 ? `${job.description.substring(0, 100)}...` : job.description}
                      </div>
                    )}
                  </td>
                  <td style={{ padding: '12px', color: '#f3f4f6' }}>{job.company}</td>
                  <td style={{ padding: '12px', color: '#f3f4f6' }}>{job.location}</td>
                  <td style={{ padding: '12px', color: '#10b981', fontWeight: 'bold' }}>{job.salary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Niciun rezultat */}
      {jobs.length === 0 && !isLoading && !error && (
        <div style={{ textAlign: 'center', padding: '3rem', color: '#9ca3af' }}>
          <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🔍</div>
          <h3 style={{ fontSize: '1.25rem', marginBottom: '0.5rem' }}>Nu am găsit joburi</h3>
          <p>Încearcă alt cuvânt sau verifică terminalul pentru erori.</p>
        </div>
      )}
    </div>
  );
};

export default LiveHunt;
