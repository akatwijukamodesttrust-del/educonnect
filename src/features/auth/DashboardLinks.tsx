import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from './AuthContext';
import './dashboard.css';

export function DashboardLinks() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const [canSell, setCanSell] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!userId) {
      setCanSell(false);
      setIsAdmin(false);
      return;
    }
    let active = true;

    supabase.rpc('i_can_sell').then(({ data }) => {
      if (active) setCanSell(data === true);
    });
    supabase.rpc('i_am_marketplace_admin').then(({ data }) => {
      if (active) setIsAdmin(data === true);
    });

    return () => {
      active = false;
    };
  }, [userId]);

  return (
    <nav className="dash-links" aria-label="Dashboard links">
      <h2>Explore</h2>
      <ul>
        <li><Link to="/marketplace">Marketplace</Link></li>
        <li><Link to="/search">Search people</Link></li>
        <li><Link to="/messages">Messages</Link></li>
        <li><Link to="/settings/profile">My profile</Link></li>
      </ul>

      {canSell && (
        <>
          <h2>Selling</h2>
          <ul>
            <li><Link to="/marketplace/new">Create a listing</Link></li>
            <li><Link to="/marketplace/mine">My listings</Link></li>
          </ul>
        </>
      )}

      {isAdmin && (
        <>
          <h2>Administration</h2>
          <ul>
            <li><Link to="/admin/verification">Guardian link requests</Link></li>
            <li><Link to="/admin/reports">Message reports</Link></li>
            <li><Link to="/admin/listings">Listings admin</Link></li>
            <li><Link to="/admin/listing-reports">Listing reports</Link></li>
          </ul>
        </>
      )}
    </nav>
  );
}