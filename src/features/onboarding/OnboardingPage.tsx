import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { supabase } from '../../lib/supabase';
import { OnboardingStep0, type AccountType } from './OnboardingStep0';
import { OnboardingStep1, type SharedDetails, type ValidDetails } from './OnboardingStep1';
import { OnboardingStep2 } from './OnboardingStep2';
import { OnboardingStep3 } from './OnboardingStep3';
import { EMPTY_FORMS, validateAndBuild, type RoleForms } from './onboardingForms';
import { useDistricts } from './useDistricts';
import { useRoles } from './useRoles';

export function OnboardingPage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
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
  const [forms, setForms] = useState<RoleForms>(EMPTY_FORMS);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const isMinor = accountType === 'learner_minor';
  const labels = Object.fromEntries(rolesState.roles.map((r) => [r.code, r.label]));

  async function handleFinish() {
    setSubmitError(null);
    if (!validDetails) {
      setSubmitError('Your basic details are missing. Go back to Step 1.');
      return;
    }

    const built = validateAndBuild(forms, selectedRoles, isMinor);
    if (built.ok === false) {
      setSubmitError(built.error);
      return;
    }

    setSubmitting(true);
    const { error } = await supabase.rpc('complete_onboarding', {
      p_full_name: validDetails.fullName,
      p_district_id: validDetails.districtId,
      p_is_minor: isMinor,
      p_phone: validDetails.phone,
      p_whatsapp: validDetails.whatsapp,
      p_roles: selectedRoles,
      p_role_data: built.roleData,
    });
    setSubmitting(false);

    if (error) {
      setSubmitError(error.message);
      return;
    }
    navigate('/dashboard', { replace: true });
  }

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
          <OnboardingStep3
            roleCodes={selectedRoles}
            labels={labels}
            forms={forms}
            onChange={setForms}
            districts={districtsState.districts}
            submitting={submitting}
            error={submitError}
            onBack={() => setStep(2)}
            onFinish={handleFinish}
          />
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