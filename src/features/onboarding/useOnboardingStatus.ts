import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth/AuthContext';

export type OnboardingStatus = 'loading' | 'completed' | 'incomplete' | 'error';

export function useOnboardingStatus(): OnboardingStatus {
  const { user } = useAuth();
  const [status, setStatus] = useState<OnboardingStatus>('loading');

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setStatus('loading');

    supabase
      .from('profiles')
      .select('onboarding_completed_at')
      .eq('id', user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error || !data) {
          setStatus('error');
          return;
        }
        setStatus(data.onboarding_completed_at ? 'completed' : 'incomplete');
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  return status;
}