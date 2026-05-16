import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

const Companies: React.FC = () => {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="py-6">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-semibold text-gray-900">Monitored Companies</h1>
        <div className="mt-6">
          <div className="bg-white shadow rounded-lg p-6">
            <p className="text-gray-600">Company management interface will be implemented here.</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Companies;
