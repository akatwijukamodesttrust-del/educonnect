import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useOnboardingStatus } from './useOnboardingStatus';

type Props = {
  require: 'completed' | 'incomplete';
  children: ReactNode;
};

export function OnboardingGate({ require, children }: Props) {
  const status = useOnboardingStatus();

  if (status === 'loading') return <p className="auth-loading">Loading...</p>;

  if (status === 'error') {
    return <p className="auth-loading">We could not load your profile. Please refresh and try again.</p>;
  }

  if (require === 'completed' && status === 'incomplete') {
    return <Navigate to="/onboarding" replace />;
  }

  if (require === 'incomplete' && status === 'completed') {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}