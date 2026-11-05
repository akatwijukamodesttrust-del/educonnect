import { useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { OnboardingStep0, type AccountType } from './OnboardingStep0';
import { OnboardingStep1, type SharedDetails, type ValidDetails } from './OnboardingStep1';
import { useDistricts } from './useDistricts';

export function OnboardingPage() {
  const { user, signOut } = useAuth();
  const { districts, loading, error } = useDistricts();

  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [accountType, setAccountType] = useState<AccountType | null>(null);
  const [details, setDetails] = useState<SharedDetails>({
    fullName: '',
    districtId: null,
    phone: '',
    whatsapp: '',
  });
  const [validDetails, setValidDetails] = useState<ValidDetails | null>(null);

  const districtName = districts.find((d) => d.id === validDetails?.districtId)?.name;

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
          <OnboardingStep1
            accountType={accountType}
            details={details}
            onChange={setDetails}
            districts={districts}
            districtsLoading={loading}
            districtsError={error}
            onBack={() => setStep(0)}
            onContinue={(valid) => {
              setValidDetails(valid);
              setStep(2);
            }}
          />
        )}

        {step === 2 && (
          <>
            <h1>Step 2</h1>
            <p>
              Details captured for <strong>{validDetails?.fullName}</strong>
              {districtName ? ` in ${districtName}` : ''}. Choosing roles comes next.
            </p>
            <div className="step-actions">
              <button type="button" className="secondary-button" onClick={() => setStep(1)}>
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