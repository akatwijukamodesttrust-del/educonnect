import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth/AuthContext';
import { listingImageUrl } from './listingImages';
import { VerifiedBadge } from './VerifiedBadge';
import { ListingComments } from './ListingComments';
import '../auth/auth.css';
import './marketplace.css';

type ListingDetail = {
  id: string;
  title: string;
  description: string;
  category_name: string;
  listing_type: 'product' | 'service';
  price_ugx: number | null;
  offers_delivery: boolean;
  district_name: string | null;
  status: string;
  seller_id: string;
  seller_username: string | null;
  seller_name: string | null;
  is_owner: boolean;
  image_paths: string[];
  is_verified: boolean;
  suspension_reason: string | null;
};

const STATUS_LABELS: Record<string, string> = {
  draft: 'Draft. Buyers cannot see this listing.',
  hidden: 'Hidden by an administrator.',
  suspended: 'Suspended by an administrator. Buyers cannot see this listing.',
  sold: 'Marked as sold.',
  ended: 'This listing has ended.',
};

function formatPrice(price: number | null) {
  return price === null ? 'Ask for a quote' : `UGX ${Number(price).toLocaleString('en-UG')}`;
}

export function MarketplaceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { session, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const userId = session?.user.id ?? null;

  const [listing, setListing] = useState<ListingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [canMessage, setCanMessage] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!id || authLoading) return;
    let active = true;
    setLoading(true);
    setError(null);

    (async () => {
      const { data, error: rpcError } = await supabase.rpc('get_listing', { p_id: id });
      if (!active) return;
      if (rpcError) {
        setListing(null);
        setError('This listing could not be loaded.');
        setLoading(false);
        return;
      }

      const row = ((data ?? []) as ListingDetail[])[0] ?? null;
      setListing(row);

      if (row && userId && !row.is_owner) {
        const { data: ok } = await supabase.rpc('can_message_person', { p_user: row.seller_id });
        if (active) setCanMessage(ok === true);
      } else if (active) {
        setCanMessage(false);
      }
      if (active) setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [id, userId, authLoading]);

  async function handleMessageSeller() {
    if (!listing) return;
    setError(null);
    setNotice(null);
    const { data: conversationId, error: startError } = await supabase.rpc('start_conversation', {
      p_other: listing.seller_id,
    });
    if (startError) {
      setError(startError.message);
      return;
    }
    navigate(`/messages/${conversationId}`);
  }

  async function handleReport() {
    if (!listing) return;
    setError(null);
    setNotice(null);
    const reason = window.prompt('Why are you reporting this listing? (3 to 500 characters)');
    if (reason === null) return;

    const { error: reportError } = await supabase.rpc('report_listing', {
      p_id: listing.id,
      p_reason: reason,
    });
    if (reportError) {
      setError(reportError.message);
      return;
    }
    setNotice('Thank you. An administrator will review this listing.');
  }

  const sellerLabel = listing?.seller_name || listing?.seller_username || 'Member';

  return (
    <main className="auth-page">
      <div className="auth-card market-wide">
        {loading && <p className="market-meta">Loading...</p>}

        {!loading && !listing && (
          <>
            <h1>Listing not found</h1>
            <p className="market-meta">
              {error ?? 'This listing does not exist or is no longer available.'}
            </p>
          </>
        )}

        {!loading && listing && (
          <>
            <h1>{listing.title}{listing.is_verified && <VerifiedBadge />}</h1>

            {(listing.image_paths ?? []).length > 0 && (
              <div className="market-gallery">
                {(listing.image_paths ?? []).map((p, i) => (
                  <a key={p} href={listingImageUrl(p)} target="_blank" rel="noreferrer">
                    <img src={listingImageUrl(p)} alt={`${listing.title} picture ${i + 1}`} loading="lazy" />
                  </a>
                ))}
              </div>
            )}

            {STATUS_LABELS[listing.status] && (
              <p className="market-meta" role="status">{STATUS_LABELS[listing.status]}</p>
            )}

            {listing.status === 'suspended' && listing.suspension_reason && (
              <p className="market-meta">Reason: {listing.suspension_reason}</p>
            )}
            <p className="market-price">{formatPrice(listing.price_ugx)}</p>
            <p className="market-meta">
              {listing.listing_type === 'product' ? 'Product' : 'Service'} · {listing.category_name}
              {listing.district_name ? ` · ${listing.district_name}` : ''}
            </p>

            {listing.listing_type === 'product' && (
              <p className="market-meta">
                {listing.offers_delivery ? 'Delivery available' : 'Collection only'}
              </p>
            )}

            <p className="market-description">{listing.description}</p>

            <p className="market-meta">
              Seller:{' '}
              {listing.seller_username ? (
                <Link to={`/u/${listing.seller_username}`}>{sellerLabel}</Link>
              ) : (
                sellerLabel
              )}
            </p>

            {error && <p className="auth-error" role="alert">{error}</p>}
            {notice && <p className="market-meta" role="status">{notice}</p>}

            <div className="market-actions">
              {listing.is_owner && (
                <p className="market-meta">
                  This is your listing. <Link to={`/marketplace/${listing.id}/edit`}>Edit it</Link>
                </p>
              )}

              {!listing.is_owner && !session && (
                <Link to="/login" state={{ from: `/marketplace/${listing.id}` }}>
                  Sign in to message the seller
                </Link>
              )}

              {!listing.is_owner && session && canMessage && (
                <button type="button" onClick={handleMessageSeller}>Message seller</button>
              )}

              {!listing.is_owner && session && !canMessage && (
                <p className="market-meta">Messaging this seller is not available for your account.</p>
              )}

              {!listing.is_owner && session && (
                <button type="button" className="market-secondary" onClick={handleReport}>
                  Report this listing
                </button>
              )}
            </div>
          </>
        )}

        {!loading && listing && listing.status === 'active' && (
          <ListingComments listingId={listing.id} />
        )}

        <p className="auth-switch">
          <Link to="/marketplace">Back to marketplace</Link>
        </p>
      </div>
    </main>
  );
}