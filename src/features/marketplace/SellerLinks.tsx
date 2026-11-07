import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth/AuthContext';

// Shows seller shortcuts, only to signed-in people who are allowed to sell.
export function SellerLinks() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const [canSell, setCanSell] = useState(false);

  useEffect(() => {
    if (!userId) {
      setCanSell(false);
      return;
    }
    let active = true;
    supabase.rpc('i_can_sell').then(({ data }) => {
      if (active) setCanSell(data === true);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  if (!canSell) return null;

  return (
    <p className="market-meta">
      <Link to="/marketplace/new">Create a listing</Link> &middot;{' '}
      <Link to="/marketplace/mine">My listings</Link>
    </p>
  );
}