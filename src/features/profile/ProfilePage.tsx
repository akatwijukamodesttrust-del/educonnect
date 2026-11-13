import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import {
  ArrowRight,
  Camera,
  GraduationCap,
  HelpCircle,
  Mail,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Search,
  Send,
  ShieldCheck,
  ShoppingBag,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { supabase } from '../../lib/supabase';
import { PublicLayout } from '../../components/PublicLayout';
import { listingImageUrl } from '../marketplace/listingImages';
import './profile-dashboard.css';

const USERNAME_PATTERN = /^[a-z0-9_]{3,30}$/;
const PHONE_PATTERN = /^\+?[0-9 ]{7,20}$/;

const profileSchema = z
  .object({
    username: z.string().trim().toLowerCase(),
    fullName: z
      .string()
      .trim()
      .min(2, 'Enter your full name (at least 2 characters).')
      .max(120, 'Full name must be 120 characters or fewer.'),
    bio: z.string().trim().max(1000, 'Bio must be 1000 characters or fewer.'),
  })
  .refine((d) => d.username === '' || USERNAME_PATTERN.test(d.username), {
    message:
      'Username must be 3 to 30 characters: lowercase letters, digits or underscores. Leave it empty to skip.',
    path: ['username'],
  });

type RoleChip = { code: string; label: string };
type GuardianStatus = 'pending' | 'confirmed' | 'revoked';
type ListingStatus = 'draft' | 'active' | 'sold' | 'ended' | 'hidden' | 'suspended';

type ListingSummary = {
  id: string;
  title: string;
  status: ListingStatus;
  price_ugx: number | null;
  cover_path: string | null;
  is_verified: boolean;
};

type ChildLink = {
  learner_id: string;
  status: GuardianStatus;
  learner_name: string | null;
  learner_username: string | null;
};

type PostRow = {
  id: string;
  body: string | null;
  image_path: string | null;
  created_at: string;
};

type ConnectionStatus = 'pending' | 'accepted';
type ConnectionDirection = 'incoming' | 'outgoing' | 'connected';

type ConnectionEntry = {
  id: string;
  status: ConnectionStatus;
  direction: ConnectionDirection;
  other_user_id: string;
  other_name: string | null;
  other_username: string | null;
  created_at: string;
};

type DiscoverPerson = {
  id: string;
  full_name: string | null;
  username: string | null;
  role_labels: string[];
  district_name: string | null;
  joined_at: string;
};

type Dashboard = {
  username: string | null;
  fullName: string | null;
  bio: string | null;
  avatarPath: string | null;
  roles: RoleChip[];
  districtName: string | null;
  regionName: string | null;
  phone: string | null;
  whatsapp: string | null;
  isMinor: boolean;
  asLearner: GuardianStatus | null;
  children: ChildLink[];
  listings: ListingSummary[];
  connections: ConnectionEntry[];
};

function initialsFrom(fullName: string | null, username: string | null): string {
  const src = (fullName ?? username ?? '?').trim();
  const parts = src.split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase() || '?';
}

function formatPrice(price: number | null): string {
  return price === null ? 'Ask for a quote' : `UGX ${Number(price).toLocaleString('en-UG')}`;
}

function avatarImageUrl(path: string): string {
  return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
}

function normalizeWhatsAppNumber(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '');
  if (digits.startsWith('0')) return '256' + digits.slice(1);
  if (digits.startsWith('256')) return digits;
  if (digits.length === 9) return '256' + digits;
  return digits;
}

function whatsappHref(raw: string): string {
  const number = normalizeWhatsAppNumber(raw);
  const message = encodeURIComponent(
    'Hello! I found your contact on EDUCONNECT and wanted to reach out.',
  );
  return `https://wa.me/${number}?text=${message}`;
}

function telHref(raw: string): string {
  return `tel:${raw.replace(/[^0-9+]/g, '')}`;
}

const STATUS_BADGE: Record<ListingStatus, string> = {
  draft: 'Draft',
  active: 'Active',
  sold: 'Sold',
  ended: 'Ended',
  hidden: 'Hidden',
  suspended: 'Suspended',
};

async function loadDashboard(userId: string): Promise<Dashboard> {
  const [profileRes, rolesRes, privateRes, contactsRes, asLearnerRes, asGuardianRes, listingsRes] =
    await Promise.all([
      supabase
        .from('profiles')
        .select('username, full_name, bio, district_id, avatar_path')
        .eq('id', userId)
        .maybeSingle(),
      supabase.from('user_roles').select('role_code, roles(label)').eq('user_id', userId),
      supabase.from('user_private').select('is_minor').eq('user_id', userId).maybeSingle(),
      supabase.from('user_contacts').select('phone, whatsapp').eq('user_id', userId).maybeSingle(),
      supabase.from('guardian_links').select('status').eq('learner_id', userId).maybeSingle(),
      supabase.from('guardian_links').select('learner_id, status').eq('guardian_id', userId),
      supabase.rpc('list_my_listings'),
    ]);

  const profile = profileRes.data as
    | {
        username: string | null;
        full_name: string | null;
        bio: string | null;
        district_id: number | null;
        avatar_path: string | null;
      }
    | null;
  const districtId = profile?.district_id ?? null;

  const childRows = (asGuardianRes.data ?? []) as { learner_id: string; status: GuardianStatus }[];
  const childIds = childRows.map((c) => c.learner_id);

  const [districtRes, childProfilesRes] = await Promise.all([
    districtId
      ? supabase.from('districts').select('name, regions(name)').eq('id', districtId).maybeSingle()
      : Promise.resolve({ data: null as unknown }),
    childIds.length > 0
      ? supabase.from('profiles').select('id, full_name, username').in('id', childIds)
      : Promise.resolve({ data: [] as unknown[] }),
  ]);

  const childNameMap = new Map<string, { name: string | null; username: string | null }>();
  for (const p of (childProfilesRes.data ?? []) as Array<{
    id: string;
    full_name: string | null;
    username: string | null;
  }>) {
    childNameMap.set(p.id, { name: p.full_name, username: p.username });
  }

  const roles: RoleChip[] = ((rolesRes.data ?? []) as Array<{
    role_code: string;
    roles: { label: string } | { label: string }[] | null;
  }>)
    .filter((r) => r.role_code !== 'general')
    .map((r) => {
      const rolesRel = Array.isArray(r.roles) ? r.roles[0] : r.roles;
      return { code: r.role_code, label: rolesRel?.label ?? r.role_code };
    });

  const districtData = districtRes.data as
    | { name: string; regions: { name: string } | { name: string }[] | null }
    | null;
  const regionsRel = districtData?.regions
    ? Array.isArray(districtData.regions)
      ? districtData.regions[0]
      : districtData.regions
    : null;

  const contacts = contactsRes.data as { phone: string | null; whatsapp: string | null } | null;

  return {
    username: profile?.username ?? null,
    fullName: profile?.full_name ?? null,
    bio: profile?.bio ?? null,
    avatarPath: profile?.avatar_path ?? null,
    roles,
    districtName: districtData?.name ?? null,
    regionName: regionsRel?.name ?? null,
    phone: contacts?.phone ?? null,
    whatsapp: contacts?.whatsapp ?? null,
    isMinor: (privateRes.data as { is_minor: boolean } | null)?.is_minor ?? false,
    asLearner: (asLearnerRes.data as { status: GuardianStatus } | null)?.status ?? null,
    children: childRows.map((c) => ({
      learner_id: c.learner_id,
      status: c.status,
      learner_name: childNameMap.get(c.learner_id)?.name ?? null,
      learner_username: childNameMap.get(c.learner_id)?.username ?? null,
    })),
    listings: ((listingsRes.data ?? []) as ListingSummary[]).slice(),
    connections: [],
  };
}

async function loadConnections(userId: string): Promise<ConnectionEntry[]> {
  const { data, error } = await supabase
    .from('connections')
    .select('id, requester_id, recipient_id, status, created_at')
    .or(`requester_id.eq.${userId},recipient_id.eq.${userId}`);

  if (error) {
    console.error('loadConnections error:', error);
    return [];
  }

  const rows = (data ?? []) as Array<{
    id: string;
    requester_id: string;
    recipient_id: string;
    status: ConnectionStatus;
    created_at: string;
  }>;

  const otherIds = Array.from(
    new Set(rows.map((r) => (r.requester_id === userId ? r.recipient_id : r.requester_id))),
  );

  const { data: profilesData } = otherIds.length
    ? await supabase.from('profiles').select('id, full_name, username').in('id', otherIds)
    : { data: [] as Array<{ id: string; full_name: string | null; username: string | null }> };

  const profileMap = new Map(
    (profilesData ?? []).map((p) => [p.id, p]),
  );

  return rows.map((r) => {
    const otherId = r.requester_id === userId ? r.recipient_id : r.requester_id;
    const other = profileMap.get(otherId);
    const direction: ConnectionDirection =
      r.status === 'accepted' ? 'connected' : r.requester_id === userId ? 'outgoing' : 'incoming';
    return {
      id: r.id,
      status: r.status,
      direction,
      other_user_id: otherId,
      other_name: other?.full_name ?? null,
      other_username: other?.username ?? null,
      created_at: r.created_at,
    };
  });
}

async function loadPosts(userId: string): Promise<{ posts: PostRow[]; recentCount: number }> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const [postsRes, countRes] = await Promise.all([
    supabase
      .from('posts')
      .select('id, body, image_path, created_at')
      .eq('author_id', userId)
      .is('removed_at', null)
      .order('created_at', { ascending: false })
      .limit(20),
    supabase
      .from('posts')
      .select('id', { count: 'exact', head: true })
      .eq('author_id', userId)
      .is('removed_at', null)
      .gte('created_at', since),
  ]);
  if (postsRes.error) {
    console.error('loadPosts error:', postsRes.error);
  }
  if (countRes.error) {
    console.error('loadPosts count error:', countRes.error);
  }
  return {
    posts: (postsRes.data ?? []) as PostRow[],
    recentCount: countRes.count ?? 0,
  };
}

type EditFormProps = {
  userId: string;
  initial: { username: string | null; fullName: string | null; bio: string | null };
  onSaved: () => void;
  onCancel: () => void;
};

function EditForm({ userId, initial, onSaved, onCancel }: EditFormProps) {
  const [username, setUsername] = useState(initial.username ?? '');
  const [fullName, setFullName] = useState(initial.fullName ?? '');
  const [bio, setBio] = useState(initial.bio ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const parsed = profileSchema.safeParse({ username, fullName, bio });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }

    setSaving(true);
    const { error: updateError } = await supabase
      .from('profiles')
      .update({
        username: parsed.data.username === '' ? null : parsed.data.username,
        full_name: parsed.data.fullName,
        bio: parsed.data.bio === '' ? null : parsed.data.bio,
      })
      .eq('id', userId);
    setSaving(false);

    if (updateError) {
      setError(
        updateError.code === '23505'
          ? 'That username is already taken. Try another.'
          : updateError.message,
      );
      return;
    }
    onSaved();
  }

  return (
    <form className="profile-dash-form" onSubmit={handleSubmit} noValidate>
      <label>
        Username (optional)
        <input
          autoComplete="username"
          placeholder="e.g. sarah_teacher"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
      </label>
      <label>
        Full name
        <input autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
      </label>
      <label>
        Bio (optional)
        <textarea rows={4} value={bio} onChange={(e) => setBio(e.target.value)} />
      </label>
      {error && (
        <p className="profile-dash-error" role="alert">
          {error}
        </p>
      )}
      <div className="profile-dash-form-actions">
        <button type="submit" className="profile-dash-btn primary" disabled={saving}>
          {saving ? 'Saving...' : 'Save profile'}
        </button>
        <button
          type="button"
          className="profile-dash-btn secondary"
          onClick={onCancel}
          disabled={saving}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

type ContactsCardProps = {
  initial: { phone: string | null; whatsapp: string | null };
  onSaved: () => void;
};

function ContactsCard({ initial, onSaved }: ContactsCardProps) {
  const [editing, setEditing] = useState(false);
  const [phone, setPhone] = useState(initial.phone ?? '');
  const [whatsapp, setWhatsapp] = useState(initial.whatsapp ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!editing) {
      setPhone(initial.phone ?? '');
      setWhatsapp(initial.whatsapp ?? '');
    }
  }, [initial.phone, initial.whatsapp, editing]);

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (phone && !PHONE_PATTERN.test(phone)) {
      setError('Enter a valid phone number (digits, optional +).');
      return;
    }
    if (whatsapp && !PHONE_PATTERN.test(whatsapp)) {
      setError('Enter a valid WhatsApp number (digits, optional +).');
      return;
    }
    setSaving(true);
    const { error: rpcError } = await supabase.rpc('update_my_contacts', {
      p_phone: phone.trim(),
      p_whatsapp: whatsapp.trim(),
    });
    setSaving(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    setEditing(false);
    onSaved();
  }

  return (
    <div className="profile-dash-card">
      <div className="profile-dash-card-head">
        <h2>
          <Phone size={18} /> Contacts
        </h2>
        {!editing && (
          <button type="button" className="profile-dash-action" onClick={() => setEditing(true)}>
            <Pencil size={14} /> Edit
          </button>
        )}
      </div>
      <div className="profile-dash-card-body">
        {editing ? (
          <form className="profile-dash-contact-form" onSubmit={handleSave} noValidate>
            <label>
              Phone number
              <input
                type="tel"
                autoComplete="tel"
                placeholder="e.g. +256 700 000000"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </label>
            <label>
              WhatsApp number
              <input
                type="tel"
                autoComplete="tel"
                placeholder="e.g. +256 700 000000"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
              />
            </label>
            <p className="profile-dash-contact-hint">
              These numbers are not shown on your public profile. They are used for account
              recovery and to help buyers or connections reach you when you share them.
            </p>
            {error && (
              <p className="profile-dash-error" role="alert">
                {error}
              </p>
            )}
            <div className="profile-dash-form-actions">
              <button type="submit" className="profile-dash-btn primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save contacts'}
              </button>
              <button
                type="button"
                className="profile-dash-btn secondary"
                onClick={() => {
                  setEditing(false);
                  setError(null);
                }}
                disabled={saving}
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div>
            <div className="profile-dash-contact-row">
              <div className="profile-dash-info-icon">
                <Phone size={16} />
              </div>
              <div className="profile-dash-contact-body">
                <div className="profile-dash-info-label">Phone</div>
                <div className="profile-dash-info-value">
                  {initial.phone ? (
                    <a className="profile-dash-tel-link" href={telHref(initial.phone)}>
                      {initial.phone}
                    </a>
                  ) : (
                    'Not set'
                  )}
                </div>
              </div>
            </div>
            {initial.whatsapp ? (
              <div style={{ marginTop: 14 }}>
                <div className="profile-dash-info-label" style={{ marginBottom: 6 }}>
                  WhatsApp
                </div>
                <a
                  className="profile-dash-wa-button"
                  href={whatsappHref(initial.whatsapp)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageCircle size={18} /> Message on WhatsApp
                </a>
                <div className="profile-dash-wa-caption">
                  Opens WhatsApp at {initial.whatsapp} with a message ready to send.
                </div>
              </div>
            ) : (
              <div className="profile-dash-contact-row">
                <div className="profile-dash-info-icon">
                  <MessageCircle size={16} />
                </div>
                <div className="profile-dash-contact-body">
                  <div className="profile-dash-info-label">WhatsApp</div>
                  <div className="profile-dash-info-value">Not set</div>
                </div>
              </div>
            )}
            <p className="profile-dash-contact-hint">
              To change your email address, contact support from the Help Centre.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function FindPeople({
  refreshKey,
  onConnected,
}: {
  refreshKey: number;
  onConnected: () => void;
}) {
  const [search, setSearch] = useState('');
  const [people, setPeople] = useState<DiscoverPerson[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      supabase
        .rpc('list_connectable_people', {
          p_search: search.trim() === '' ? null : search.trim(),
        })
        .then(({ data, error: rpcError }) => {
          if (!active) return;
          if (rpcError) {
            console.error('list_connectable_people error:', rpcError);
            setError(rpcError.message);
          } else {
            setPeople((data ?? []) as DiscoverPerson[]);
            setError(null);
          }
          setLoading(false);
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, refreshKey]);

  async function connect(personId: string) {
    setBusyId(personId);
    setError(null);
    const { error: rpcError } = await supabase.rpc('send_connection_request', {
      p_user: personId,
    });
    setBusyId(null);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    onConnected();
  }

  return (
    <div className="profile-dash-card">
      <div className="profile-dash-card-head">
        <h2>
          <Users size={18} /> Find people
        </h2>
      </div>
      <div className="profile-dash-card-body">
        <div className="profile-dash-search">
          <Search size={16} />
          <input
            type="search"
            placeholder="Search by name or @username"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {error && (
          <p className="profile-dash-error" role="alert">
            {error}
          </p>
        )}
        {loading ? (
          <div className="profile-dash-placeholder">Loading people...</div>
        ) : people.length === 0 ? (
          <div className="profile-dash-placeholder">
            {search.trim()
              ? 'No one matches your search.'
              : 'No one to connect with right now. Check back later.'}
          </div>
        ) : (
          people.map((p) => (
            <div className="profile-dash-conn" key={p.id}>
              <div className="profile-dash-child-avatar" aria-hidden="true">
                {initialsFrom(p.full_name, p.username)}
              </div>
              <div className="profile-dash-child-body">
                <div className="profile-dash-child-name">
                  {p.username ? (
                    <Link to={`/u/${p.username}`}>
                      {p.full_name ?? `@${p.username}`}
                    </Link>
                  ) : (
                    p.full_name ?? 'Member'
                  )}
                </div>
                <div className="profile-dash-child-meta">
                  {p.username ? `@${p.username}` : 'No username'}
                  {p.role_labels.length > 0 && ` · ${p.role_labels.join(', ')}`}
                  {p.district_name && ` · ${p.district_name}`}
                </div>
              </div>
              <div className="profile-dash-conn-actions">
                <button
                  type="button"
                  className="profile-dash-btn primary"
                  disabled={busyId === p.id}
                  onClick={() => void connect(p.id)}
                >
                  {busyId === p.id ? 'Sending...' : 'Connect'}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function ProfilePage() {
  const { user } = useAuth();
  const userId = user?.id;
  const email = user?.email ?? '';

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [data, setData] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  const postFileRef = useRef<HTMLInputElement | null>(null);
  const [posts, setPosts] = useState<PostRow[]>([]);
  const [recentCount, setRecentCount] = useState(0);
  const [postBody, setPostBody] = useState('');
  const [postFile, setPostFile] = useState<File | null>(null);
  const [postPreview, setPostPreview] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    setError(null);
    loadDashboard(userId)
      .then((d) => {
        if (active) {
          setData(d);
          setLoading(false);
        }
      })
      .catch((e: unknown) => {
        if (active) {
          setError(e instanceof Error ? e.message : String(e));
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [userId, reloadKey]);

  useEffect(() => {
    if (!saved) return;
    const id = setTimeout(() => setSaved(false), 3000);
    return () => clearTimeout(id);
  }, [saved]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    loadPosts(userId).then((r) => {
      if (active) {
        setPosts(r.posts);
        setRecentCount(r.recentCount);
      }
    });
    return () => {
      active = false;
    };
  }, [userId, reloadKey]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    loadConnections(userId).then((conns) => {
      if (active) {
        setData((prev) => (prev ? { ...prev, connections: conns } : prev));
      }
    });
    return () => {
      active = false;
    };
  }, [userId, reloadKey]);

  useEffect(() => {
    return () => {
      if (postPreview) URL.revokeObjectURL(postPreview);
    };
  }, [postPreview]);

  function handlePostImageSelect(file: File) {
    if (!file.type.startsWith('image/')) {
      setPostError('Please choose an image file.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setPostError('Image is too large. Please choose one under 8 MB.');
      return;
    }
    setPostError(null);
    setPostFile(file);
    setPostPreview(URL.createObjectURL(file));
  }

  function handlePostImageRemove() {
    setPostFile(null);
    setPostPreview(null);
  }

  async function handleCreatePost() {
    if (!userId) return;
    setPostError(null);
    const body = postBody.trim();
    if (!body && !postFile) {
      setPostError('Add some text or a picture to your post.');
      return;
    }
    if (body.length > 2000) {
      setPostError('Posts must be 2000 characters or fewer.');
      return;
    }
    setPosting(true);

    let imagePath: string | null = null;
    if (postFile) {
      const ext = (postFile.name.split('.').pop() ?? 'jpg').toLowerCase();
      const path = `${userId}/post-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from('post-images')
        .upload(path, postFile, { cacheControl: '3600', upsert: false });
      if (uploadError) {
        setPosting(false);
        setPostError(uploadError.message);
        return;
      }
      imagePath = path;
    }

    const { error: rpcError } = await supabase.rpc('create_post', {
      p_body: body || null,
      p_image_path: imagePath,
    });

    setPosting(false);
    if (rpcError) {
      if (imagePath) {
        await supabase.storage.from('post-images').remove([imagePath]);
      }
      setPostError(rpcError.message);
      return;
    }

    setPostBody('');
    setPostFile(null);
    setPostPreview(null);
    setReloadKey((k) => k + 1);
  }

  async function handleAvatarChange(file: File) {
    if (!userId) return;
    if (!file.type.startsWith('image/')) {
      setAvatarError('Please choose an image file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvatarError('Image is too large. Please choose one under 5 MB.');
      return;
    }
    setAvatarError(null);
    setAvatarUploading(true);

    const ext = (file.name.split('.').pop() ?? 'jpg').toLowerCase();
    const path = `${userId}/avatar-${Date.now()}.${ext}`;
    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(path, file, { cacheControl: '3600', upsert: false });

    if (uploadError) {
      setAvatarUploading(false);
      setAvatarError(uploadError.message);
      return;
    }

    const { error: updateError } = await supabase
      .from('profiles')
      .update({ avatar_path: path })
      .eq('id', userId);

    setAvatarUploading(false);
    if (updateError) {
      setAvatarError(updateError.message);
      return;
    }
    setReloadKey((k) => k + 1);
  }

  if (!userId) {
    return (
      <PublicLayout>
        <div className="profile-dash-error-page">
          <p>Please sign in to view your profile.</p>
          <p>
            <Link to="/login">Sign in</Link>
          </p>
        </div>
      </PublicLayout>
    );
  }

  if (loading || !data) {
    return (
      <PublicLayout>
        <div className="profile-dash-loading">
          {error ? `Could not load your dashboard: ${error}` : 'Loading your dashboard...'}
        </div>
      </PublicLayout>
    );
  }

  const initials = initialsFrom(data.fullName, data.username);
  const guardianChip =
    data.isMinor && data.asLearner
      ? data.asLearner === 'confirmed'
        ? { label: 'Guardian confirmed', cls: 'confirmed' }
        : data.asLearner === 'pending'
          ? { label: 'Guardian pending', cls: 'pending' }
          : { label: 'No guardian link', cls: 'pending' }
      : null;

  const topListings = data.listings.slice(0, 5);
  const activeCount = data.listings.filter((l) => l.status === 'active').length;

  function handleSaved() {
    setEditing(false);
    setSaved(true);
    setReloadKey((k) => k + 1);
  }

  async function respondToConnection(connectionId: string, accept: boolean) {
    const { error: rpcError } = await supabase.rpc('respond_to_connection_request', {
      p_connection_id: connectionId,
      p_accept: accept,
    });
    if (rpcError) {
      console.error('respond_to_connection_request failed:', rpcError);
      return;
    }
    setReloadKey((k) => k + 1);
  }

  async function removeConnection(connectionId: string) {
    const { error: rpcError } = await supabase.rpc('remove_connection', {
      p_connection_id: connectionId,
    });
    if (rpcError) {
      console.error('remove_connection failed:', rpcError);
      return;
    }
    setReloadKey((k) => k + 1);
  }

  return (
    <PublicLayout>
      <section className="profile-dash-hero">
        <div className="profile-dash-hero-inner">
          <button
            type="button"
            className="profile-dash-avatar-button"
            onClick={() => fileInputRef.current?.click()}
            disabled={avatarUploading}
            title="Change profile picture"
            aria-label="Change profile picture"
          >
            {data.avatarPath ? (
              <img
                className="profile-dash-avatar-image"
                src={avatarImageUrl(data.avatarPath)}
                alt=""
              />
            ) : (
              initials
            )}
            <span className="profile-dash-avatar-hint">
              {avatarUploading ? 'Uploading...' : 'Change'}
            </span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleAvatarChange(f);
              e.target.value = '';
            }}
          />

          <div className="profile-dash-head">
            <h1>{data.fullName || 'Your profile'}</h1>
            <div className="profile-dash-username">
              {data.username ? `@${data.username}` : 'No username set yet'}
            </div>
            {(data.roles.length > 0 || guardianChip) && (
              <div className="profile-dash-chips">
                {data.roles.map((r) => (
                  <span key={r.code} className="profile-dash-chip">
                    {r.label}
                  </span>
                ))}
                {guardianChip && (
                  <span className={`profile-dash-chip ${guardianChip.cls}`}>
                    {guardianChip.label}
                  </span>
                )}
              </div>
            )}
            {data.bio && <p className="profile-dash-bio">{data.bio}</p>}
            {avatarError && (
              <p className="profile-dash-bio" style={{ color: '#fecaca' }} role="alert">
                {avatarError}
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="profile-dash-body">
        <div className="profile-dash-body-inner">
          <div>
            <div className="profile-dash-card">
              <div className="profile-dash-card-head">
                <h2>
                  <UserCircle size={18} /> Personal information
                </h2>
                {!editing && (
                  <button
                    type="button"
                    className="profile-dash-action"
                    onClick={() => setEditing(true)}
                  >
                    <Pencil size={14} /> Edit
                  </button>
                )}
              </div>
              <div className="profile-dash-card-body">
                {saved && <p className="profile-dash-saved">Profile saved.</p>}
                {editing ? (
                  <EditForm
                    userId={userId}
                    initial={{
                      username: data.username,
                      fullName: data.fullName,
                      bio: data.bio,
                    }}
                    onSaved={handleSaved}
                    onCancel={() => setEditing(false)}
                  />
                ) : (
                  <ul className="profile-dash-info">
                    <li>
                      <div className="profile-dash-info-icon">
                        <UserCircle size={16} />
                      </div>
                      <div className="profile-dash-info-body">
                        <div className="profile-dash-info-label">Full name</div>
                        <div className="profile-dash-info-value">
                          {data.fullName || 'Not set'}
                        </div>
                      </div>
                    </li>
                    <li>
                      <div className="profile-dash-info-icon">
                        <Mail size={16} />
                      </div>
                      <div className="profile-dash-info-body">
                        <div className="profile-dash-info-label">Email</div>
                        <div className="profile-dash-info-value">{email || 'Not set'}</div>
                      </div>
                    </li>
                    <li>
                      <div className="profile-dash-info-icon">
                        <GraduationCap size={16} />
                      </div>
                      <div className="profile-dash-info-body">
                        <div className="profile-dash-info-label">Roles</div>
                        <div className="profile-dash-info-value">
                          {data.roles.length > 0
                            ? data.roles.map((r) => r.label).join(', ')
                            : 'No roles yet'}
                        </div>
                      </div>
                    </li>
                    <li>
                      <div className="profile-dash-info-icon">
                        <MapPin size={16} />
                      </div>
                      <div className="profile-dash-info-body">
                        <div className="profile-dash-info-label">Location</div>
                        <div className="profile-dash-info-value">
                          {data.districtName
                            ? data.regionName
                              ? `${data.districtName}, ${data.regionName}`
                              : data.districtName
                            : 'Not set'}
                        </div>
                      </div>
                    </li>
                    {data.isMinor && (
                      <li>
                        <div className="profile-dash-info-icon">
                          <ShieldCheck size={16} />
                        </div>
                        <div className="profile-dash-info-body">
                          <div className="profile-dash-info-label">Learner status</div>
                          <div className="profile-dash-info-value">
                            {data.asLearner === 'confirmed'
                              ? 'Guardian link confirmed'
                              : data.asLearner === 'pending'
                                ? 'Waiting for a guardian link to be confirmed'
                                : 'No guardian link yet. Ask a parent or guardian to link your account.'}
                          </div>
                        </div>
                      </li>
                    )}
                  </ul>
                )}
              </div>
            </div>

            {!data.isMinor && (
              <ContactsCard
                initial={{ phone: data.phone, whatsapp: data.whatsapp }}
                onSaved={() => {
                  setSaved(true);
                  setReloadKey((k) => k + 1);
                }}
              />
            )}

            <div className="profile-dash-card">
              <div className="profile-dash-card-head">
                <h2>
                  <ArrowRight size={18} /> Quick links
                </h2>
              </div>
              <div className="profile-dash-card-body">
                <ul className="profile-dash-links">
                  <li>
                    <Link to="/dashboard">
                      Dashboard <ArrowRight size={16} />
                    </Link>
                  </li>
                  <li>
                    <Link to="/marketplace/mine">
                      My listings <ArrowRight size={16} />
                    </Link>
                  </li>
                  {(data.isMinor || data.children.length > 0) && (
                    <li>
                      <Link to={data.isMinor ? '/settings/guardian' : '/settings/link-child'}>
                        {data.isMinor ? 'Guardian link' : 'Linked learners'}{' '}
                        <ArrowRight size={16} />
                      </Link>
                    </li>
                  )}
                  <li>
                    <Link to="/help">
                      Help Centre <HelpCircle size={16} />
                    </Link>
                  </li>
                  <li>
                    <Link to="/marketplace">
                      Marketplace <ShoppingBag size={16} />
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div>
            <div className="profile-dash-card">
              <div className="profile-dash-card-head">
                <h2>
                  <ShoppingBag size={18} /> My listings
                </h2>
                <Link to="/marketplace/mine" className="profile-dash-action">
                  View all <ArrowRight size={14} />
                </Link>
              </div>
              <div className="profile-dash-card-body">
                {data.listings.length === 0 ? (
                  <div className="profile-dash-placeholder">
                    You have no listings yet.{' '}
                    <Link to="/marketplace/new">Create one</Link>.
                  </div>
                ) : (
                  <>
                    <div className="profile-dash-info-label" style={{ marginBottom: 6 }}>
                      {activeCount} of 20 active listings used
                    </div>
                    {topListings.map((l) => (
                      <div className="profile-dash-listing" key={l.id}>
                        {l.cover_path ? (
                          <img
                            className="profile-dash-listing-thumb"
                            src={listingImageUrl(l.cover_path)}
                            alt=""
                            loading="lazy"
                          />
                        ) : (
                          <div className="profile-dash-listing-thumb" aria-hidden="true">
                            <ShoppingBag size={22} />
                          </div>
                        )}
                        <div className="profile-dash-listing-body">
                          <Link
                            to={`/marketplace/${l.id}`}
                            className="profile-dash-listing-title"
                          >
                            {l.title}
                          </Link>
                          <div className="profile-dash-listing-meta">
                            <span>{formatPrice(l.price_ugx)}</span>
                            <span className={`profile-dash-badge ${l.status}`}>
                              {STATUS_BADGE[l.status]}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                    {data.listings.length > topListings.length && (
                      <div style={{ marginTop: 10, textAlign: 'right' }}>
                        <Link to="/marketplace/mine" className="profile-dash-action">
                          See {data.listings.length - topListings.length} more{' '}
                          <ArrowRight size={14} />
                        </Link>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            <div className="profile-dash-card">
              <div className="profile-dash-card-head">
                <h2>My posts</h2>
                {!data.isMinor && (
                  <span className="profile-dash-info-label">
                    {recentCount >= 5 ? 'No posts left today' : `${5 - recentCount} of 5 left today`}
                  </span>
                )}
              </div>
              <div className="profile-dash-card-body">
                {!data.isMinor && (
                  <div className="profile-dash-composer">
                    <textarea
                      placeholder="Share something with the EDUCONNECT community..."
                      value={postBody}
                      onChange={(e) => setPostBody(e.target.value)}
                      maxLength={2000}
                      disabled={posting}
                    />
                    {postPreview && (
                      <div className="profile-dash-composer-image-preview">
                        <img src={postPreview} alt="" />
                        <button
                          type="button"
                          className="profile-dash-composer-image-remove"
                          onClick={handlePostImageRemove}
                          aria-label="Remove image"
                          disabled={posting}
                        >
                          <X size={14} />
                        </button>
                      </div>
                    )}
                    <div className="profile-dash-composer-bar">
                      <label className="profile-dash-composer-file">
                        <Camera size={16} /> {postFile ? 'Change picture' : 'Add picture'}
                        <input
                          ref={postFileRef}
                          type="file"
                          accept="image/*"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handlePostImageSelect(f);
                            e.target.value = '';
                          }}
                          disabled={posting}
                        />
                      </label>
                      <span className="profile-dash-composer-count">
                        {postBody.length}/2000
                      </span>
                      <button
                        type="button"
                        className="profile-dash-btn primary"
                        onClick={() => void handleCreatePost()}
                        disabled={posting || (!postBody.trim() && !postFile) || recentCount >= 5}
                      >
                        <Send size={14} /> {posting ? 'Posting...' : 'Post'}
                      </button>
                    </div>
                    {postError && (
                      <p className="profile-dash-error" role="alert">
                        {postError}
                      </p>
                    )}
                  </div>
                )}
                {data.isMinor && (
                  <div className="profile-dash-placeholder">
                    Learners under 18 cannot create posts. You can still view everything else on
                    EDUCONNECT.
                  </div>
                )}
                {!data.isMinor && posts.length === 0 && (
                  <div className="profile-dash-placeholder">
                    You have not posted anything yet.
                  </div>
                )}
                {posts.map((p) => (
                  <div className="profile-dash-post" key={p.id}>
                    {p.body && <p className="profile-dash-post-body">{p.body}</p>}
                    {p.image_path && (
                      <img
                        className="profile-dash-post-image"
                        src={
                          supabase.storage.from('post-images').getPublicUrl(p.image_path).data
                            .publicUrl
                        }
                        alt=""
                        loading="lazy"
                      />
                    )}
                    <div className="profile-dash-post-meta">
                      {new Date(p.created_at).toLocaleString('en-UG', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <FindPeople
              refreshKey={reloadKey}
              onConnected={() => setReloadKey((k) => k + 1)}
            />

            {(() => {
              const incoming = data.connections.filter((c) => c.direction === 'incoming');
              const outgoing = data.connections.filter((c) => c.direction === 'outgoing');
              const accepted = data.connections.filter((c) => c.direction === 'connected');
              return (
                <div className="profile-dash-card">
                  <div className="profile-dash-card-head">
                    <h2>Connections</h2>
                    {accepted.length > 0 && (
                      <span className="profile-dash-info-label">
                        {accepted.length} connected
                      </span>
                    )}
                  </div>
                  <div className="profile-dash-card-body">
                    {incoming.length > 0 && (
                      <>
                        <div className="profile-dash-info-label" style={{ marginBottom: 6 }}>
                          Connection requests ({incoming.length})
                        </div>
                        {incoming.map((c) => (
                          <div className="profile-dash-conn" key={c.id}>
                            <div className="profile-dash-child-avatar" aria-hidden="true">
                              {initialsFrom(c.other_name, c.other_username)}
                            </div>
                            <div className="profile-dash-child-body">
                              <div className="profile-dash-child-name">
                                {c.other_name ?? 'Member'}
                              </div>
                              <div className="profile-dash-child-meta">
                                {c.other_username ? `@${c.other_username}` : 'No username'}
                              </div>
                            </div>
                            <div className="profile-dash-conn-actions">
                              <button
                                type="button"
                                className="profile-dash-btn primary"
                                onClick={() => void respondToConnection(c.id, true)}
                              >
                                Accept
                              </button>
                              <button
                                type="button"
                                className="profile-dash-btn secondary"
                                onClick={() => void respondToConnection(c.id, false)}
                              >
                                Decline
                              </button>
                            </div>
                          </div>
                        ))}
                        <div style={{ height: 14 }} />
                      </>
                    )}

                    <div className="profile-dash-info-label" style={{ marginBottom: 6 }}>
                      Your connections ({accepted.length})
                    </div>
                    {accepted.length === 0 ? (
                      <div className="profile-dash-placeholder" style={{ padding: '14px 0' }}>
                        You have no connections yet.
                      </div>
                    ) : (
                      accepted.map((c) => (
                        <div className="profile-dash-conn" key={c.id}>
                          <div className="profile-dash-child-avatar" aria-hidden="true">
                            {initialsFrom(c.other_name, c.other_username)}
                          </div>
                          <div className="profile-dash-child-body">
                            <div className="profile-dash-child-name">
                              {c.other_username ? (
                                <Link to={`/u/${c.other_username}`}>
                                  {c.other_name ?? `@${c.other_username}`}
                                </Link>
                              ) : (
                                c.other_name ?? 'Member'
                              )}
                            </div>
                            <div className="profile-dash-child-meta">
                              {c.other_username ? `@${c.other_username}` : 'No username'}
                            </div>
                          </div>
                          <div className="profile-dash-conn-actions">
                            <button
                              type="button"
                              className="profile-dash-action"
                              onClick={() => void removeConnection(c.id)}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ))
                    )}

                    {outgoing.length > 0 && (
                      <>
                        <div style={{ height: 14 }} />
                        <div className="profile-dash-info-label" style={{ marginBottom: 6 }}>
                          Requests you sent ({outgoing.length})
                        </div>
                        {outgoing.map((c) => (
                          <div className="profile-dash-conn" key={c.id}>
                            <div className="profile-dash-child-avatar" aria-hidden="true">
                              {initialsFrom(c.other_name, c.other_username)}
                            </div>
                            <div className="profile-dash-child-body">
                              <div className="profile-dash-child-name">
                                {c.other_name ?? 'Member'}
                              </div>
                              <div className="profile-dash-child-meta">
                                Waiting on {c.other_username ? `@${c.other_username}` : 'them'}
                              </div>
                            </div>
                            <div className="profile-dash-conn-actions">
                              <button
                                type="button"
                                className="profile-dash-action"
                                onClick={() => void removeConnection(c.id)}
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ))}
                      </>
                    )}

                    {data.children.length > 0 && (
                      <>
                        <div style={{ height: 14 }} />
                        <div className="profile-dash-info-label" style={{ marginBottom: 6 }}>
                          Linked learners
                        </div>
                        {data.children.map((c) => (
                          <div className="profile-dash-child" key={c.learner_id}>
                            <div className="profile-dash-child-avatar" aria-hidden="true">
                              {initialsFrom(c.learner_name, c.learner_username)}
                            </div>
                            <div className="profile-dash-child-body">
                              <div className="profile-dash-child-name">
                                {c.learner_name ?? 'Learner'}
                              </div>
                              <div className="profile-dash-child-meta">
                                {c.learner_username ? `@${c.learner_username}` : 'No username'} ·{' '}
                                {c.status === 'confirmed'
                                  ? 'Confirmed'
                                  : c.status === 'pending'
                                    ? 'Pending admin review'
                                    : 'Revoked'}
                              </div>
                            </div>
                          </div>
                        ))}
                      </>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}