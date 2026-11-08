import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { VerifiedBadge } from './VerifiedBadge';
import '../auth/auth.css';
import './marketplace.css';

type Row = {
  id: string;
  title: string;
  status: string;
  price_ugx: number | null;
  seller_username: string | null;
  seller_email: string;
  is_verified: boolean;
  is_flagged: boolean;
  flag_note: string | null;
  suspension_reason: string | null;
  open_reports: number;
  created_at: string;
};

type Filters = { q: string; status: string; flagged: string; verified: string };

const PAGE_SIZE = 30;
const EMPTY_FILTERS: Filters = { q: '', status: '', flagged: '', verified: '' };

function toBool(value: string): boolean | null {
  if (value === 'yes') return true;
  if (value === 'no') return false;
  return null;
}

function formatPrice(price: number | null) {
  return price === null ? 'Ask for a quote' : `UGX ${Number(price).toLocaleString('en-UG')}`;
}

export function AdminListingsPage() {
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<Filters>(EMPTY_FILTERS);
  const [rows, setRows] = useState<Row[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async (f: Filters, offset: number) => {
    setLoading(true);
    setError(null);
    if (offset === 0) setApplied(f);

    const { data, error: rpcError } = await supabase.rpc('admin_list_listings', {
      p_query: f.q.trim(),
      p_status: f.status === '' ? null : f.status,
      p_flagged: toBool(f.flagged),
      p_verified: toBool(f.verified),
      p_limit: PAGE_SIZE,
      p_offset: offset,
    });
    setLoading(false);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    const list = (data ?? []) as Row[];
    setRows((prev) => (offset === 0 ? list : [...prev, ...list]));
    setHasMore(list.length === PAGE_SIZE);
  }, []);

  useEffect(() => {
    let active = true;
    supabase.rpc('i_am_marketplace_admin').then(({ data }) => {
      if (!active) return;
      const ok = data === true;
      setIsAdmin(ok);
      if (ok) void load(EMPTY_FILTERS, 0);
    });
    return () => {
      active = false;
    };
  }, [load]);

  function handleSearch(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void load(filters, 0);
  }

  async function finish(message: string) {
    setNotice(message);
    await load(applied, 0);
  }

  async function toggleVerified(row: Row) {
    setError(null);
    setNotice(null);
    setBusyId(row.id);
    const { error: rpcError } = await supabase.rpc('admin_set_listing_verified', {
      p_id: row.id,
      p_verified: !row.is_verified,
    });
    setBusyId(null);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    await finish(row.is_verified ? 'Verified tick removed.' : 'Listing verified.');
  }

  async function toggleFlag(row: Row) {
    setError(null);
    setNotice(null);
    let note: string | null = null;
    if (!row.is_flagged) {
      const answer = window.prompt('Add a short internal note for this flag (optional).');
      if (answer === null) return;
      note = answer;
    }
    setBusyId(row.id);
    const { error: rpcError } = await supabase.rpc('admin_set_listing_flag', {
      p_id: row.id,
      p_flagged: !row.is_flagged,
      p_note: note,
    });
    setBusyId(null);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    await finish(row.is_flagged ? 'Flag removed.' : 'Listing flagged.');
  }

  async function suspend(row: Row) {
    setError(null);
    setNotice(null);
    const reason = window.prompt(
      'Why is this listing being suspended? The seller will see this reason. (3 to 500 characters)',
    );
    if (reason === null) return;
    setBusyId(row.id);
    const { error: rpcError } = await supabase.rpc('admin_suspend_listing', {
      p_id: row.id,
      p_reason: reason,
    });
    setBusyId(null);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    await finish('Listing suspended.');
  }

  async function restore(row: Row) {
    setError(null);
    setNotice(null);
    setBusyId(row.id);
    const { error: rpcError } = await supabase.rpc('admin_restore_listing', { p_id: row.id });
    setBusyId(null);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    await finish('Listing restored.');
  }

  async function remove(row: Row) {
    setError(null);
    setNotice(null);
    const reason = window.prompt(
      `Delete "${row.title}" permanently? Enter a reason (3 to 500 characters). This cannot be undone.`,
    );
    if (reason === null) return;
    setBusyId(row.id);
    const { data, error: rpcError } = await supabase.rpc('admin_delete_listing', {
      p_id: row.id,
      p_reason: reason,
    });
    if (rpcError) {
      setBusyId(null);
      setError(rpcError.message);
      return;
    }
    const paths = (data ?? []) as string[];
    if (paths.length > 0) {
      await supabase.storage.from('listing-images').remove(paths);
    }
    setBusyId(null);
    await finish('Listing deleted.');
  }

  if (isAdmin === null) return <p className="auth-loading">Loading...</p>;

  if (!isAdmin) {
    return (
      <main className="auth-page">
        <div className="auth-card market-wide">
          <h1>Listings admin</h1>
          <p className="market-meta">This page is not available for your account.</p>
          <p className="auth-switch"><Link to="/dashboard">Back to dashboard</Link></p>
        </div>
      </main>
    );
  }

  return (
    <main className="auth-page">
      <div className="auth-card market-wide">
        <h1>Listings admin</h1>

        <p className="market-meta">
          <Link to="/admin/listing-reports">Go to listing reports</Link>
        </p>

        <form onSubmit={handleSearch} noValidate className="market-filters">
          <label>
            Search by title, seller username or email
            <input value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} />
          </label>

          <div className="market-filter-row">
            <label>
              Status
              <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
                <option value="">Any status</option>
                <option value="active">Active</option>
                <option value="draft">Draft</option>
                <option value="sold">Sold</option>
                <option value="ended">Ended</option>
                <option value="hidden">Hidden</option>
                <option value="suspended">Suspended</option>
              </select>
            </label>

            <label>
              Flagged
              <select value={filters.flagged} onChange={(e) => setFilters({ ...filters, flagged: e.target.value })}>
                <option value="">Any</option>
                <option value="yes">Flagged only</option>
                <option value="no">Not flagged</option>
              </select>
            </label>

            <label>
              Verified
              <select value={filters.verified} onChange={(e) => setFilters({ ...filters, verified: e.target.value })}>
                <option value="">Any</option>
                <option value="yes">Verified only</option>
                <option value="no">Not verified</option>
              </select>
            </label>
          </div>

          <button type="submit" disabled={loading}>
            {loading ? 'Searching...' : 'Search'}
          </button>
        </form>

        {error && <p className="auth-error" role="alert">{error}</p>}
        {notice && <p className="market-meta" role="status">{notice}</p>}

        {!loading && rows.length === 0 && !error && (
          <p className="market-meta">No listings match these filters.</p>
        )}

        <div className="market-list">
          {rows.map((r) => (
            <article className="market-item" key={r.id}>
              <h2>
                <Link to={`/marketplace/${r.id}`}>{r.title}</Link>
                {r.is_verified && <VerifiedBadge />}
              </h2>
              <span className="market-meta">
                Status: {r.status} &middot; {formatPrice(r.price_ugx)}
              </span>
              <span className="market-meta">
                Seller: {r.seller_username ?? 'no username'} &middot; {r.seller_email}
              </span>
              {r.open_reports > 0 && (
                <span className="market-meta">Open reports: {r.open_reports}</span>
              )}
              {r.is_flagged && (
                <span className="market-meta">Flagged{r.flag_note ? `: ${r.flag_note}` : ''}</span>
              )}
              {r.suspension_reason && (
                <span className="market-meta">Suspension reason: {r.suspension_reason}</span>
              )}

              <div className="market-actions">
                <button type="button" className="market-secondary" disabled={busyId === r.id} onClick={() => void toggleVerified(r)}>
                  {r.is_verified ? 'Remove tick' : 'Verify'}
                </button>
                <button type="button" className="market-secondary" disabled={busyId === r.id} onClick={() => void toggleFlag(r)}>
                  {r.is_flagged ? 'Unflag' : 'Flag'}
                </button>
                {r.status === 'suspended' || r.status === 'hidden' ? (
                  <button type="button" className="market-secondary" disabled={busyId === r.id} onClick={() => void restore(r)}>
                    Restore
                  </button>
                ) : (
                  <button type="button" className="market-secondary" disabled={busyId === r.id} onClick={() => void suspend(r)}>
                    Suspend
                  </button>
                )}
                <button type="button" className="market-secondary" disabled={busyId === r.id} onClick={() => void remove(r)}>
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>

        {hasMore && (
          <button
            type="button"
            className="market-secondary"
            disabled={loading}
            onClick={() => void load(applied, rows.length)}
          >
            {loading ? 'Loading...' : 'Load more'}
          </button>
        )}

        <p className="auth-switch"><Link to="/dashboard">Back to dashboard</Link></p>
      </div>
    </main>
  );
}