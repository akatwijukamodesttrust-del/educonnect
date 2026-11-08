import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth/AuthContext';
import { listingImageUrl } from './listingImages';
import { SellerLinks } from './SellerLinks';
import { VerifiedBadge } from './VerifiedBadge';
import '../auth/auth.css';
import './marketplace.css';

type Listing = {
  id: string;
  title: string;
  snippet: string;
  category_name: string;
  listing_type: 'product' | 'service';
  price_ugx: number | null;
  offers_delivery: boolean;
  district_name: string | null;
  cover_path: string | null;
  is_verified: boolean;
  seller_username: string | null;
  seller_name: string | null;
};

type Filters = { q: string; category: string; type: string; district: string };

const PAGE_SIZE = 20;
const EMPTY_FILTERS: Filters = { q: '', category: '', type: '', district: '' };

function formatPrice(price: number | null) {
  return price === null ? 'Ask for a quote' : `UGX ${Number(price).toLocaleString('en-UG')}`;
}

export function MarketplacePage() {
  const { session } = useAuth();
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<Filters>(EMPTY_FILTERS);
  const [categories, setCategories] = useState<{ id: number; name: string }[]>([]);
  const [districts, setDistricts] = useState<{ id: number; name: string }[]>([]);
  const [results, setResults] = useState<Listing[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    supabase
      .from('marketplace_categories')
      .select('id, name')
      .order('sort_order')
      .then(({ data }) => setCategories((data ?? []) as { id: number; name: string }[]));

    supabase
      .from('districts')
      .select('id, name')
      .order('name')
      .then(({ data }) => setDistricts((data ?? []) as { id: number; name: string }[]));

    void runSearch(EMPTY_FILTERS, 0);
    // Runs once on first load to show the latest listings.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function runSearch(f: Filters, offset: number) {
    setLoading(true);
    setError(null);
    if (offset === 0) setApplied(f);

    const { data, error: rpcError } = await supabase.rpc('search_listings', {
      p_query: f.q.trim(),
      p_category_id: f.category === '' ? null : Number(f.category),
      p_listing_type: f.type === '' ? null : f.type,
      p_district_id: f.district === '' ? null : Number(f.district),
      p_limit: PAGE_SIZE,
      p_offset: offset,
    });

    setSearched(true);
    setLoading(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }

    const rows = (data ?? []) as Listing[];
    setResults((prev) => (offset === 0 ? rows : [...prev, ...rows]));
    setHasMore(rows.length === PAGE_SIZE);
  }

  function changeFilter(key: keyof Filters, value: string) {
    const next = { ...filters, [key]: value };
    setFilters(next);
    void runSearch(next, 0);
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void runSearch(filters, 0);
  }

  return (
    <main className="auth-page">
      <div className="auth-card market-wide">
        <h1>Marketplace</h1>
        <SellerLinks />

        <form onSubmit={handleSubmit} noValidate className="market-filters">
          <label>
            Search listings
            <input
              placeholder="e.g. uniforms, lab equipment, school bus"
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            />
          </label>

          <div className="market-filter-row">
            <label>
              Category
              <select value={filters.category} onChange={(e) => changeFilter('category', e.target.value)}>
                <option value="">All categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>

            <label>
              Type
              <select value={filters.type} onChange={(e) => changeFilter('type', e.target.value)}>
                <option value="">Products and services</option>
                <option value="product">Products</option>
                <option value="service">Services</option>
              </select>
            </label>

            <label>
              District
              <select value={filters.district} onChange={(e) => changeFilter('district', e.target.value)}>
                <option value="">All districts</option>
                {districts.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </label>
          </div>

          <button type="submit" disabled={loading}>
            {loading ? 'Searching...' : 'Search'}
          </button>
        </form>

        {error && <p className="auth-error" role="alert">{error}</p>}

        {searched && !loading && results.length === 0 && !error && (
          <p className="market-meta">No listings match your search.</p>
        )}

        <div className="market-list">
          {results.map((l) => (
            <article className="market-item" key={l.id}>
              {l.cover_path && (
                <img className="market-cover" src={listingImageUrl(l.cover_path)} alt="" loading="lazy" />
              )}
              <h2><Link to={`/marketplace/${l.id}`}>{l.title}</Link>{l.is_verified && <VerifiedBadge />}</h2>
              <span className="market-price">{formatPrice(l.price_ugx)}</span>
              <span className="market-meta">
                {l.listing_type === 'product' ? 'Product' : 'Service'} · {l.category_name}
                {l.district_name ? ` · ${l.district_name}` : ''}
              </span>
              {l.listing_type === 'product' && (
                <span className="market-meta">
                  {l.offers_delivery ? 'Delivery available' : 'Collection only'}
                </span>
              )}
              <span>{l.snippet}</span>
              <span className="market-meta">
                Seller: {l.seller_name || l.seller_username || 'Member'}
              </span>
            </article>
          ))}
        </div>

        {hasMore && (
          <button
            type="button"
            className="market-secondary"
            disabled={loading}
            onClick={() => void runSearch(applied, results.length)}
          >
            {loading ? 'Loading...' : 'Load more'}
          </button>
        )}

        <p className="auth-switch">
          {session ? <Link to="/dashboard">Back to dashboard</Link> : <Link to="/">Back to homepage</Link>}
        </p>
      </div>
    </main>
  );
}