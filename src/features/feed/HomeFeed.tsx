import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight, Heart, MessageCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth/AuthContext';
import { listingImageUrl } from '../marketplace/listingImages';
import { VerifiedBadge } from '../marketplace/VerifiedBadge';
import './feed.css';

type FeedItem = {
  id: string;
  title: string;
  snippet: string;
  category_name: string;
  listing_type: 'product' | 'service';
  price_ugx: number | null;
  offers_delivery: boolean;
  district_name: string | null;
  seller_username: string | null;
  seller_name: string | null;
  created_at: string;
  cover_path: string | null;
  is_verified: boolean;
};

type Engagement = { likes: number; comments: number; liked: boolean };

type EngagementRow = {
  listing_id: string;
  like_count: number | string;
  comment_count: number | string;
  i_liked: boolean;
};

const NO_ENGAGEMENT: Engagement = { likes: 0, comments: 0, liked: false };

const PAGE_SIZE = 10;

function formatPrice(price: number | null) {
  return price === null ? 'Ask for a quote' : `UGX ${Number(price).toLocaleString('en-UG')}`;
}

function timeAgo(iso: string) {
  const seconds = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;
  return new Date(iso).toLocaleDateString('en-UG', { dateStyle: 'medium' });
}

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.slice(0, 2).map((p) => p[0]).join('');
  return (letters || 'M').toUpperCase();
}

export function HomeFeed({ search }: { search: string }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const [items, setItems] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [canSell, setCanSell] = useState(false);
  const requestId = useRef(0);
  const navigate = useNavigate();
  const [engagement, setEngagement] = useState<Record<string, Engagement>>({});
  const busyLikes = useRef<Set<string>>(new Set());

  // Wait briefly after typing before searching
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 400);
    return () => clearTimeout(timer);
  }, [search]);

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

  async function loadEngagement(ids: string[]) {
    if (ids.length === 0) return;
    const { data } = await supabase.rpc('get_listing_engagement', { p_ids: ids });
    const rows = (data ?? []) as EngagementRow[];
    setEngagement((prev) => {
      const next = { ...prev };
      for (const r of rows) {
        next[r.listing_id] = {
          likes: Number(r.like_count),
          comments: Number(r.comment_count),
          liked: r.i_liked,
        };
      }
      return next;
    });
  }

  async function toggleLike(listingId: string) {
    if (!userId) {
      navigate('/login');
      return;
    }
    if (busyLikes.current.has(listingId)) return;
    busyLikes.current.add(listingId);

    const before = engagement[listingId] ?? NO_ENGAGEMENT;
    const after: Engagement = {
      ...before,
      liked: !before.liked,
      likes: Math.max(0, before.likes + (before.liked ? -1 : 1)),
    };
    setEngagement((prev) => ({ ...prev, [listingId]: after }));

    const { error: likeError } = await supabase.rpc('set_listing_reaction', {
      p_listing: listingId,
      p_liked: after.liked,
    });
    busyLikes.current.delete(listingId);
    if (likeError) {
      setEngagement((prev) => ({ ...prev, [listingId]: before }));
    }
  }

  async function load(q: string, offset: number) {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);

    const { data, error: rpcError } = await supabase.rpc('search_listings', {
      p_query: q,
      p_limit: PAGE_SIZE,
      p_offset: offset,
    });
    if (id !== requestId.current) return;
    setLoading(false);

    if (rpcError) {
      setError('The latest listings could not be loaded. Please try again.');
      return;
    }
    const rows = (data ?? []) as FeedItem[];
    setItems((prev) => (offset === 0 ? rows : [...prev, ...rows]));
    setHasMore(rows.length === PAGE_SIZE);
    void loadEngagement(rows.map((r) => r.id));
  }

  useEffect(() => {
    void load(query, 0);
    // Reloads from the top whenever the search text changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  return (
    <>
      {canSell && (
        <div className="create-post">
          <div className="avatar own-avatar">+</div>
          <Link className="post-placeholder" to="/marketplace/new">
            Post a listing on the marketplace...
          </Link>
        </div>
      )}

      {error && <p className="feed-message error" role="alert">{error}</p>}

      {!loading && !error && items.length === 0 && (
        <p className="feed-message">
          {query ? 'No listings match your search.' : 'No listings have been posted yet.'}
        </p>
      )}

      {items.map((l) => {
        const seller = l.seller_name || l.seller_username || 'Member';
        const eng = engagement[l.id] ?? NO_ENGAGEMENT;
        return (
          <article className="post-card" key={l.id}>
            <div className="post-header">
              <div className="avatar">{initialsOf(seller)}</div>
              <div className="post-author">
                <strong>{seller}</strong>
                <span>
                  {l.listing_type === 'product' ? 'Product' : 'Service'} &middot;{' '}
                  {l.district_name ?? 'Uganda'}
                </span>
                <small>{timeAgo(l.created_at)}</small>
              </div>
            </div>

            <h3 className="feed-title">
              <Link to={`/marketplace/${l.id}`}>{l.title}</Link>
              {l.is_verified && <VerifiedBadge />}
            </h3>
            <p className="feed-price">{formatPrice(l.price_ugx)}</p>

            {l.cover_path && (
              <Link to={`/marketplace/${l.id}`}>
                <img className="feed-cover" src={listingImageUrl(l.cover_path)} alt="" loading="lazy" />
              </Link>
            )}

            <p className="post-content">{l.snippet}</p>
            <span className="post-tag">{l.category_name}</span>
            {l.listing_type === 'product' && (
              <span className="feed-delivery">
                {l.offers_delivery ? 'Delivery available' : 'Collection only'}
              </span>
            )}

            <div className="post-actions">
              <button
                type="button"
                className={`like-button${eng.liked ? ' liked' : ''}`}
                aria-pressed={eng.liked}
                aria-label={eng.liked ? 'Remove your like' : 'Like this listing'}
                onClick={() => void toggleLike(l.id)}
              >
                <Heart size={16} /> {eng.likes}
              </button>
              <Link className="comment-link" to={`/marketplace/${l.id}`} aria-label="View comments">
                <MessageCircle size={16} /> {eng.comments}
              </Link>
              <Link to={`/marketplace/${l.id}`}>
                View listing <ChevronRight size={14} />
              </Link>
            </div>
          </article>
        );
      })}

      {loading && <p className="feed-message">Loading...</p>}

      {hasMore && !loading && (
        <button type="button" className="feed-more" onClick={() => void load(query, items.length)}>
          Load more
        </button>
      )}
    </>
  );
}