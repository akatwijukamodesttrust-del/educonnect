import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  BookOpen,
  FileText,
  GraduationCap,
  MapPin,
  MessageCircle,
  ShoppingBag,
  UserPlus,
  Users,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth/AuthContext';
import { PublicLayout } from '../../components/PublicLayout';
import { listingImageUrl } from '../marketplace/listingImages';
import './public-profile.css';

type PublicProfile = {
  user_id: string;
  username: string | null;
  full_name: string | null;
  bio: string | null;
  roles: string[] | null;
  subjects: string[] | null;
  teaching_mode: string | null;
  years_experience: number | null;
  district_name: string | null;
  minor: boolean;
  can_message: boolean;
};

type ConnectionRecord = {
  id: string;
  requester_id: string;
  recipient_id: string;
  status: 'pending' | 'accepted';
};

type PostItem = {
  id: string;
  body: string | null;
  image_path: string | null;
  created_at: string;
};

type ListingItem = {
  id: string;
  title: string;
  price_ugx: number | null;
  cover_path: string | null;
  is_verified: boolean;
};

const TEACHING_MODE_LABELS: Record<string, string> = {
  online: 'Online',
  physical: 'In person',
  both: 'Online and in person',
};

function initialsOf(name: string | null, username: string | null): string {
  const source = (name || username || '?').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  const letters = parts.length >= 2 ? parts[0][0] + parts[1][0] : source.slice(0, 2);
  return letters.toUpperCase();
}

function avatarImageUrl(path: string): string {
  return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
}

function postImageUrl(path: string): string {
  return supabase.storage.from('post-images').getPublicUrl(path).data.publicUrl;
}

function formatPrice(price: number | null): string {
  return price === null ? 'Ask for a quote' : `UGX ${Number(price).toLocaleString('en-UG')}`;
}

export function PublicProfilePage() {
  const { username } = useParams<{ username: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [avatarPath, setAvatarPath] = useState<string | null>(null);
  const [roleLabels, setRoleLabels] = useState<Record<string, string>>({});
  const [connection, setConnection] = useState<ConnectionRecord | null>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [listings, setListings] = useState<ListingItem[]>([]);
  const [connectionCount, setConnectionCount] = useState(0);
  const [postCount, setPostCount] = useState(0);
  const [listingCount, setListingCount] = useState(0);

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connectBusy, setConnectBusy] = useState(false);
  const [acceptBusy, setAcceptBusy] = useState(false);
  const [messageBusy, setMessageBusy] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotFound(false);
    setError(null);
    setProfile(null);
    setConnection(null);
    setPosts([]);
    setListings([]);

    (async () => {
      const rolePromise = supabase.from('roles').select('code, label');

      const { data, error: rpcError } = await supabase.rpc('get_public_profile', {
        p_username: username ?? '',
      });
      if (!active) return;

      if (rpcError) {
        setError(rpcError.message);
        setLoading(false);
        return;
      }

      const row = ((data ?? []) as PublicProfile[])[0] ?? null;
      if (!row) {
        setNotFound(true);
        setLoading(false);
        return;
      }

      setProfile(row);

      const roleRes = await rolePromise;
      if (active && roleRes.data) {
        setRoleLabels(
          Object.fromEntries(
            (roleRes.data as { code: string; label: string }[]).map((r) => [r.code, r.label]),
          ),
        );
      }

      const myId = user?.id;

      const [
        profileRowRes,
        connRes,
        postsRes,
        listingsRes,
        postCountRes,
        listingCountRes,
        connCountRes,
      ] = await Promise.all([
        supabase.from('profiles').select('avatar_path').eq('id', row.user_id).maybeSingle(),
        myId && myId !== row.user_id
          ? supabase
              .from('connections')
              .select('id, requester_id, recipient_id, status')
              .or(`requester_id.eq.${myId},recipient_id.eq.${myId}`)
          : Promise.resolve({ data: [] as ConnectionRecord[], error: null }),
        supabase
          .from('posts')
          .select('id, body, image_path, created_at')
          .eq('author_id', row.user_id)
          .is('removed_at', null)
          .order('created_at', { ascending: false })
          .limit(10),
        supabase
          .from('listings')
          .select('id, title, price_ugx, cover_path, is_verified')
          .eq('seller_id', row.user_id)
          .eq('status', 'active')
          .order('created_at', { ascending: false })
          .limit(6),
        supabase
          .from('posts')
          .select('id', { count: 'exact', head: true })
          .eq('author_id', row.user_id)
          .is('removed_at', null),
        supabase
          .from('listings')
          .select('id', { count: 'exact', head: true })
          .eq('seller_id', row.user_id)
          .eq('status', 'active'),
        supabase
          .from('connections')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'accepted')
          .or(`requester_id.eq.${row.user_id},recipient_id.eq.${row.user_id}`),
      ]);

      if (!active) return;

      if (profileRowRes.data) {
        setAvatarPath((profileRowRes.data as { avatar_path: string | null }).avatar_path);
      }

      if (myId && myId !== row.user_id) {
        const rows = (connRes.data ?? []) as ConnectionRecord[];
        const match =
          rows.find(
            (c) =>
              (c.requester_id === myId && c.recipient_id === row.user_id) ||
              (c.requester_id === row.user_id && c.recipient_id === myId),
          ) ?? null;
        setConnection(match);
      }

      if (postsRes.error) console.error('posts preview error:', postsRes.error);
      if (listingsRes.error) console.error('listings preview error:', listingsRes.error);

      setPosts((postsRes.data ?? []) as PostItem[]);
      setListings((listingsRes.data ?? []) as ListingItem[]);
      setPostCount(postCountRes.count ?? 0);
      setListingCount(listingCountRes.count ?? 0);
      setConnectionCount(connCountRes.count ?? 0);
      setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [username, user?.id, refreshKey]);

  async function handleConnect() {
    if (!profile) return;
    setConnectBusy(true);
    setError(null);
    const { error: rpcErr } = await supabase.rpc('send_connection_request', {
      p_user: profile.user_id,
    });
    setConnectBusy(false);
    if (rpcErr) {
      setError(rpcErr.message);
      return;
    }
    setRefreshKey((k) => k + 1);
  }

  async function handleAccept() {
    if (!connection) return;
    setAcceptBusy(true);
    setError(null);
    const { error: rpcErr } = await supabase.rpc('respond_to_connection_request', {
      p_connection_id: connection.id,
      p_accept: true,
    });
    setAcceptBusy(false);
    if (rpcErr) {
      setError(rpcErr.message);
      return;
    }
    setRefreshKey((k) => k + 1);
  }

  async function handleMessage() {
    if (!profile) return;
    setMessageBusy(true);
    setError(null);
    const { data: conversationId, error: startError } = await supabase.rpc('start_conversation', {
      p_other: profile.user_id,
    });
    setMessageBusy(false);
    if (startError) {
      setError(startError.message);
      return;
    }
    navigate(`/messages/${conversationId}`);
  }

  if (loading) {
    return (
      <PublicLayout>
        <div className="pp-loading">Loading profile...</div>
      </PublicLayout>
    );
  }

  if (notFound || !profile) {
    return (
      <PublicLayout>
        <div className="pp-error-page">
          <h1>Profile not found</h1>
          <p>This profile does not exist or is not available.</p>
          <p>
            <Link to="/">Back to homepage</Link>
          </p>
        </div>
      </PublicLayout>
    );
  }

  const isOwnProfile = user?.id === profile.user_id;
  const isSignedIn = !!user;
  const initials = initialsOf(profile.full_name, profile.username);

  function renderPrimaryAction() {
    if (isOwnProfile) {
      return (
        <Link to="/settings/profile" className="pp-btn primary">
          Edit my profile
        </Link>
      );
    }
    if (!isSignedIn) {
      return (
        <Link to="/login" className="pp-btn primary">
          Log in to connect
        </Link>
      );
    }
    if (!profile!.can_message) {
      return (
        <button type="button" className="pp-btn secondary" disabled>
          Cannot connect
        </button>
      );
    }
    if (connection?.status === 'accepted') {
      return (
        <button type="button" className="pp-btn connected" disabled>
          Connected ✓
        </button>
      );
    }
    if (connection?.status === 'pending') {
      if (connection.requester_id === user?.id) {
        return (
          <button type="button" className="pp-btn secondary" disabled>
            Request sent
          </button>
        );
      }
      return (
        <button
          type="button"
          className="pp-btn primary"
          onClick={() => void handleAccept()}
          disabled={acceptBusy}
        >
          <UserPlus size={16} /> {acceptBusy ? 'Accepting...' : 'Accept request'}
        </button>
      );
    }
    return (
      <button
        type="button"
        className="pp-btn primary"
        onClick={() => void handleConnect()}
        disabled={connectBusy}
      >
        <UserPlus size={16} /> {connectBusy ? 'Sending...' : 'Connect'}
      </button>
    );
  }

  return (
    <PublicLayout>
      <section className="pp-hero">
        <div className="pp-hero-inner">
          <div className="pp-avatar" aria-hidden="true">
            {avatarPath ? (
              <img src={avatarImageUrl(avatarPath)} alt="" />
            ) : (
              <span>{initials}</span>
            )}
          </div>
          <div className="pp-head">
            <h1>{profile.full_name || profile.username || 'Member'}</h1>
            {profile.username && <div className="pp-username">@{profile.username}</div>}
            <div className="pp-chips">
              {profile.roles?.map((code) => (
                <span key={code} className="pp-chip">
                  {roleLabels[code] ?? code}
                </span>
              ))}
              {profile.minor && <span className="pp-chip learner">Learner</span>}
            </div>
            {profile.bio && <p className="pp-bio">{profile.bio}</p>}
          </div>
          <div className="pp-hero-actions">
            {renderPrimaryAction()}
            {!isOwnProfile && isSignedIn && profile.can_message && (
              <button
                type="button"
                className="pp-btn secondary"
                onClick={() => void handleMessage()}
                disabled={messageBusy}
              >
                <MessageCircle size={16} /> {messageBusy ? 'Opening...' : 'Message'}
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="pp-body">
        <div className="pp-body-inner">
          <aside className="pp-sidebar">
            <div className="pp-card">
              <div className="pp-card-head">
                <h2>Stats</h2>
              </div>
              <div className="pp-card-body">
                <div className="pp-stat">
                  <Users size={16} /> <strong>{connectionCount}</strong>{' '}
                  <span>{connectionCount === 1 ? 'connection' : 'connections'}</span>
                </div>
                <div className="pp-stat">
                  <FileText size={16} /> <strong>{postCount}</strong>{' '}
                  <span>{postCount === 1 ? 'post' : 'posts'}</span>
                </div>
                <div className="pp-stat">
                  <ShoppingBag size={16} /> <strong>{listingCount}</strong>{' '}
                  <span>{listingCount === 1 ? 'listing' : 'listings'}</span>
                </div>
              </div>
            </div>

            {(profile.district_name ||
              (profile.subjects && profile.subjects.length > 0) ||
              profile.teaching_mode ||
              profile.years_experience !== null) && (
              <div className="pp-card">
                <div className="pp-card-head">
                  <h2>About</h2>
                </div>
                <div className="pp-card-body">
                  {profile.district_name && (
                    <div className="pp-info-row">
                      <MapPin size={16} /> {profile.district_name}
                    </div>
                  )}
                  {profile.subjects && profile.subjects.length > 0 && (
                    <div className="pp-info-row">
                      <BookOpen size={16} /> {profile.subjects.join(', ')}
                    </div>
                  )}
                  {profile.teaching_mode && (
                    <div className="pp-info-row">
                      <GraduationCap size={16} />{' '}
                      {TEACHING_MODE_LABELS[profile.teaching_mode] ?? profile.teaching_mode}
                    </div>
                  )}
                  {profile.years_experience !== null && (
                    <div className="pp-info-row">
                      <GraduationCap size={16} /> {profile.years_experience} years of experience
                    </div>
                  )}
                </div>
              </div>
            )}
          </aside>

          <div className="pp-main">
            {error && (
              <div className="pp-error-banner" role="alert">
                {error}
              </div>
            )}

            <div className="pp-card">
              <div className="pp-card-head">
                <h2>Posts</h2>
              </div>
              <div className="pp-card-body">
                {posts.length === 0 ? (
                  <div className="pp-placeholder">No posts yet.</div>
                ) : (
                  posts.map((p) => (
                    <div className="pp-post" key={p.id}>
                      {p.body && <p className="pp-post-body">{p.body}</p>}
                      {p.image_path && (
                        <img
                          className="pp-post-image"
                          src={postImageUrl(p.image_path)}
                          alt=""
                          loading="lazy"
                        />
                      )}
                      <div className="pp-post-meta">
                        {new Date(p.created_at).toLocaleString('en-UG', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="pp-card">
              <div className="pp-card-head">
                <h2>Listings</h2>
              </div>
              <div className="pp-card-body">
                {listings.length === 0 ? (
                  <div className="pp-placeholder">No active listings.</div>
                ) : (
                  listings.map((l) => (
                    <Link to={`/marketplace/${l.id}`} className="pp-listing" key={l.id}>
                      {l.cover_path ? (
                        <img
                          className="pp-listing-thumb"
                          src={listingImageUrl(l.cover_path)}
                          alt=""
                          loading="lazy"
                        />
                      ) : (
                        <div className="pp-listing-thumb" aria-hidden="true">
                          <ShoppingBag size={22} />
                        </div>
                      )}
                      <div className="pp-listing-body">
                        <div className="pp-listing-title">{l.title}</div>
                        <div className="pp-listing-meta">
                          <span>{formatPrice(l.price_ugx)}</span>
                          {l.is_verified && <span className="pp-badge">Verified</span>}
                        </div>
                      </div>
                    </Link>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}