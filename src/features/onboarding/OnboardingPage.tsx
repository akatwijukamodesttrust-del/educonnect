import { useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { OnboardingStep0, type AccountType } from './OnboardingStep0';

export function OnboardingPage() {
  const { user, signOut } = useAuth();
  const [step, setStep] = useState<0 | 1>(0);
  const [accountType, setAccountType] = useState<AccountType | null>(null);

  return (
    <main className="auth-page">
      <div className="auth-card">
        {step === 0 && (
          <OnboardingStep0
            value={accountType}
            onChange={setAccountType}
            onContinue={() => setStep(1)}
          />
        )}

        {step === 1 && (
          <>
            <h1>Step 1</h1>
            <p>Placeholder. You chose: {accountType}.</p>
            <div className="step-actions">
              <button type="button" className="secondary-button" onClick={() => setStep(0)}>
                Back
              </button>
            </div>
          </>
        )}

        <p className="auth-switch">
          Signed in as {user?.email}.{' '}
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              void signOut();
            }}
          >
            Sign out
          </a>
        </p>
      </div>
    </main>
  );
}