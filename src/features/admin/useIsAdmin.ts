import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { supabase } from '../../lib/supabase';

// Display check only. The database functions enforce admin rights themselves.
export function useIsAdmin() {
  const { user } = useAuth();
  const userId = user?.id;
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);

  useEffect(() => {
    if (!userId) return;
    let active = true;

    supabase
      .from('user_roles')
      .select('role_code')
      .eq('user_id', userId)
      .eq('role_code', 'admin')
      .maybeSingle()
      .then(({ data }) => {
        if (active) setIsAdmin(data !== null);
      });

    return () => {
      active = false;
    };
  }, [userId]);

  return isAdmin;
}