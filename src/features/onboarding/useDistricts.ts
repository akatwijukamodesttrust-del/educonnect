import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';

export type District = { id: number; name: string; region: string };

type Row = {
  id: number;
  name: string;
  regions: { name: string } | { name: string }[] | null;
};

export function useDistricts() {
  const [districts, setDistricts] = useState<District[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    supabase
      .from('districts')
      .select('id, name, regions(name)')
      .order('name')
      .then(({ data, error: queryError }) => {
        if (!active) return;
        if (queryError) {
          setError(queryError.message);
        } else {
          const rows = (data ?? []) as Row[];
          setDistricts(
            rows.map((row) => {
              const region = Array.isArray(row.regions) ? row.regions[0]?.name : row.regions?.name;
              return { id: row.id, name: row.name, region: region ?? 'Other' };
            }),
          );
        }
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return { districts, loading, error };
}