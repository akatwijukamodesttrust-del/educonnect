import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { listingImageUrl } from './listingImages';
import { VerifiedBadge } from './VerifiedBadge';
import '../auth/auth.css';
import './marketplace.css';

type MyListing = {
  id: string;
  title: string;
  category_name: string;
  listing_type: 'product' | 'service';
  price_ugx: number | null;
  offers_delivery: boolean;
  district_name: string | null;
  status: 'draft' | 'active' | 'sold' | 'ended' | 'hidden' | 'suspended';
  cover_path: string | null;
  is_verified: boolean;
  suspension_reason: string | null;
};

type StatusAction = { label: string; status: 'active' | 'sold' | 'ended' };

const STATUS_LABELS: Record<MyListing['status'], string> = {
  draft: 'Draft (buyers cannot see it)',
  active: 'Active',
  sold: 'Sold',
  ended: 'Ended',
  hidden: 'Hidden by an administrator',
  suspended: 'Suspended by an administrator',
};

const ACTIONS: Record<MyListing['status'], StatusAction[]> = {
  draft: [
    { label: 'Publish', status: 'active' },
    { label: 'End listing', status: 'ended' },
  ],
  active: [
    { label: 'Mark as sold', status: 'sold' },
    { label: 'End listing', status: 'ended' },
  ],
  sold: [{ label: 'Reactivate', status: 'active' }],
  ended: [{ label: 'Reactivate', status: 'active' }],
  hidden: [],
  suspended: [],
};

function formatPrice(price: number | null) {
  return price === null ? 'Ask for a quote' : `UGX ${Number(price).toLocaleString('en-UG')}`;
}

export function MyListingsPage() {
  const [listings, setListings] = useState<MyListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    supabase.rpc('list_my_listings').then(({ data, error: rpcError }) => {
      if (!active) return;
      if (rpcError) {
        setError(rpcError.message);
      } else {
        setListings((data ?? []) as MyListing[]);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  async function changeStatus(id: string, status: StatusAction['status']) {
    setError(null);
    setBusyId(id);
    const { error: rpcError } = await supabase.rpc('set_listing_status', {
      p_id: id,
      p_status: status,
    });
    setBusyId(null);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    setReloadKey((k) => k + 1);
  }

  const activeCount = listings.filter((l) => l.status === 'active').length;

  return (
    <main className="auth-page">
      <div className="auth-card market-wide">
        <h1>My listings</h1>

        <p className="market-meta">
          {activeCount} of 20 active listings used.{' '}
          <Link to="/marketplace/new">Create a listing</Link>
        </p>

        {error && <p className="auth-error" role="alert">{error}</p>}
        {loading && <p className="market-meta">Loading...</p>}

        {!loading && listings.length === 0 && !error && (
          <p className="market-meta">You have no listings yet.</p>
        )}

        <div className="market-list">
          {listings.map((l) => (
            <article className="market-item" key={l.id}>
              {l.cover_path && (
                <img className="market-cover" src={listingImageUrl(l.cover_path)} alt="" loading="lazy" />
              )}
              <h2><Link to={`/marketplace/${l.id}`}>{l.title}</Link>{l.is_verified && <VerifiedBadge />}</h2>
              <span className="market-price">{formatPrice(l.price_ugx)}</span>
              <span className="market-meta">
                {l.listing_type === 'product' ? 'Product' : 'Service'} &middot; {l.category_name}
                {l.district_name ? ` · ${l.district_name}` : ''}
              </span>
              <span className="market-meta" role="status">Status: {STATUS_LABELS[l.status]}</span>

              <div className="market-actions">
                {l.status !== 'hidden' && l.status !== 'suspended' && (
                  <Link to={`/marketplace/${l.id}/edit`}>Edit</Link>
                )}
                {ACTIONS[l.status].map((a) => (
                  <button
                    key={a.label}
                    type="button"
                    className="market-secondary"
                    disabled={busyId === l.id}
                    onClick={() => void changeStatus(l.id, a.status)}
                  >
                    {a.label}
                  </button>
                ))}
                {(l.status === 'hidden' || l.status === 'suspended') && (
                  <span className="market-meta">
                    {l.status === 'suspended' && l.suspension_reason ? `Suspended by an administrator: ${l.suspension_reason}` : 'An administrator hid this listing, so it cannot be changed.'}
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>

        <p className="auth-switch">
          <Link to="/marketplace">Back to marketplace</Link>
        </p>
      </div>
    </main>
  );
}