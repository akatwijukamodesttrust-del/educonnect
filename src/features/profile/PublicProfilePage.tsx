import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth/AuthContext';
import '../auth/auth.css';
import '../search/search.css';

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

export function PublicProfilePage() {
  const { username } = useParams<{ username: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [roleLabels, setRoleLabels] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotFound(false);

    (async () => {
      const { data: roleRows } = await supabase.from('roles').select('code, label');
      if (active) {
        setRoleLabels(
          Object.fromEntries(((roleRows ?? []) as { code: string; label: string }[]).map((r) => [r.code, r.label])),
        );
      }

      const { data, error: rpcError } = await supabase.rpc('get_public_profile', {
        p_username: username ?? '',
      });
      if (!active) return;

      if (rpcError) {
        setError(rpcError.message);
      } else {
        const row = ((data ?? []) as PublicProfile[])[0] ?? null;
        if (row) setProfile(row);
        else setNotFound(true);
      }
      setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [username]);

  async function startConversation() {
    if (!profile) return;
    setError(null);
    const { data: conversationId, error: startError } = await supabase.rpc('start_conversation', {
      p_other: profile.user_id,
    });
    if (startError) {
      setError(startError.message);
      return;
    }
    navigate(`/messages/${conversationId}`);
  }

  if (loading) return <p className="auth-loading">Loading profile...</p>;

  if (notFound || !profile) {
    return (
      <main className="auth-page">
        <div className="auth-card">
          <h1>Profile not found</h1>
          <p className="field-note">This profile does not exist or is not available.</p>
          <p className="auth-switch"><Link to="/">Back to homepage</Link></p>
        </div>
      </main>
    );
  }

  const isOwnProfile = user?.id === profile.user_id;

  return (
    <main className="auth-page">
      <div className="auth-card wide-card">
        <div className="profile-header">
          <div className="avatar profile-avatar">{initialsOf(profile.full_name, profile.username)}</div>
          <div>
            <h1>{profile.full_name || profile.username}</h1>
            {profile.username && <span className="field-note">@{profile.username}</span>}
          </div>
        </div>

        {profile.roles && profile.roles.length > 0 && (
          <p className="field-note">
            {profile.roles.map((code) => roleLabels[code] ?? code).join(' · ')}
          </p>
        )}

        {profile.district_name && <p className="field-note">{profile.district_name}</p>}

        {profile.bio && <p className="profile-bio">{profile.bio}</p>}

        {profile.subjects && profile.subjects.length > 0 && (
          <section className="role-section">
            <h2>Subjects</h2>
            <p>{profile.subjects.join(', ')}</p>
          </section>
        )}

        {profile.teaching_mode && (
          <section className="role-section">
            <h2>Tutoring</h2>
            <p>{TEACHING_MODE_LABELS[profile.teaching_mode] ?? profile.teaching_mode}</p>
          </section>
        )}

        {profile.years_experience !== null && (
          <section className="role-section">
            <h2>Experience</h2>
            <p>{profile.years_experience} years</p>
          </section>
        )}

        {error && <p className="auth-error" role="alert">{error}</p>}

        <div className="step-actions">
          {isOwnProfile && (
            <Link className="secondary-button link-as-button" to="/settings/profile">Edit my profile</Link>
          )}
          {!isOwnProfile && profile.can_message && user && (
            <button type="button" onClick={startConversation}>Message</button>
          )}
          {!isOwnProfile && !user && (
            <Link className="link-as-button" to="/login">Log in to contact</Link>
          )}
        </div>

        <p className="auth-switch"><Link to="/search">Back to search</Link></p>
      </div>
    </main>
  );
}