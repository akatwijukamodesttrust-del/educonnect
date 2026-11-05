import { useAuth } from '../auth/AuthContext';

export function OnboardingPage() {
  const { user, signOut } = useAuth();

  return (
    <main className="auth-page">
      <div className="auth-card">
        <h1>Onboarding</h1>
        <p>Placeholder. Signed in as {user?.email}.</p>
        <button type="button" onClick={() => void signOut()}>
          Sign out
        </button>
      </div>
    </main>
  );
}