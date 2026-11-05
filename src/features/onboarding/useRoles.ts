import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';

export type RoleOption = { code: string; label: string };

export function useRoles() {
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    supabase
      .from('roles')
      .select('code, label')
      .order('label')
      .then(({ data, error: queryError }) => {
        if (!active) return;
        if (queryError) {
          setError(queryError.message);
        } else {
          setRoles((data ?? []) as RoleOption[]);
        }
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return { roles, loading, error };
}