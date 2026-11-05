import { useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { OnboardingStep0, type AccountType } from './OnboardingStep0';
import { OnboardingStep1, type SharedDetails, type ValidDetails } from './OnboardingStep1';
import { OnboardingStep2 } from './OnboardingStep2';
import { useDistricts } from './useDistricts';
import { useRoles } from './useRoles';

export function OnboardingPage() {
  const { user, signOut } = useAuth();
  const districtsState = useDistricts();
  const rolesState = useRoles();

  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);
  const [accountType, setAccountType] = useState<AccountType | null>(null);
  const [details, setDetails] = useState<SharedDetails>({
    fullName: '',
    districtId: null,
    phone: '',
    whatsapp: '',
  });
  const [validDetails, setValidDetails] = useState<ValidDetails | null>(null);
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);

  const isMinor = accountType === 'learner_minor';
  const districtName = districtsState.districts.find((d) => d.id === validDetails?.districtId)?.name;
  const selectedLabels = selectedRoles.map(
    (code) => rolesState.roles.find((r) => r.code === code)?.label ?? code,
  );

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
            districts={districtsState.districts}
            districtsLoading={districtsState.loading}
            districtsError={districtsState.error}
            onBack={() => setStep(0)}
            onContinue={(valid) => {
              setValidDetails(valid);
              setSelectedRoles((prev) => (isMinor ? ['student'] : prev));
              setStep(2);
            }}
          />
        )}

        {step === 2 && (
          <OnboardingStep2
            isMinor={isMinor}
            roles={rolesState.roles}
            rolesLoading={rolesState.loading}
            rolesError={rolesState.error}
            selected={selectedRoles}
            onChange={setSelectedRoles}
            onBack={() => setStep(1)}
            onContinue={() => setStep(3)}
          />
        )}

        {step === 3 && (
          <>
            <h1>Step 3</h1>
            <p>
              <strong>{validDetails?.fullName}</strong>
              {districtName ? `, ${districtName}` : ''}. Roles chosen: {selectedLabels.join(', ')}.
            </p>
            <p className="field-note">Role-specific forms come next.</p>
            <div className="step-actions">
              <button type="button" className="secondary-button" onClick={() => setStep(2)}>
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