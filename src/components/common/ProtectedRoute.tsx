import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/src/hooks/useAuth';
import { BrandLogo } from './BrandLogo';

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { authReady, loading, user, needsEmailVerification, needsOnboarding, business } = useAuth();
  const location = useLocation();

  if (!authReady || loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center gap-4 p-6">
        <BrandLogo />
        <p className="text-sm text-[#64748B]">Loading your Firebase workspace...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!user.emailVerified || needsEmailVerification || needsOnboarding || !business) {
    return <Navigate to="/register" state={{ from: location }} replace />;
  }

  return <>{children}</>;
}
