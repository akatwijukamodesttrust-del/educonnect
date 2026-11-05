import { useState } from 'react';
import type { RoleOption } from './useRoles';
import { HIDDEN_ROLES, MINOR_ROLES, ROLE_DESCRIPTIONS } from './roleInfo';
import './onboarding.css';

type Props = {
  isMinor: boolean;
  roles: RoleOption[];
  rolesLoading: boolean;
  rolesError: string | null;
  selected: string[];
  onChange: (roles: string[]) => void;
  onBack: () => void;
  onContinue: () => void;
};

export function OnboardingStep2({
  isMinor,
  roles,
  rolesLoading,
  rolesError,
  selected,
  onChange,
  onBack,
  onContinue,
}: Props) {
  const [error, setError] = useState<string | null>(null);

  const visible = roles.filter(
    (r) => !HIDDEN_ROLES.includes(r.code) && (!isMinor || MINOR_ROLES.includes(r.code)),
  );

  function toggle(code: string) {
    if (isMinor) return; // learner accounts are always student accounts
    setError(null);
    onChange(selected.includes(code) ? selected.filter((c) => c !== code) : [...selected, code]);
  }

  function handleContinue() {
    if (selected.length === 0) {
      setError('Choose at least one role.');
      return;
    }
    onContinue();
  }

  return (
    <>
      <h1>Your roles</h1>
      <p className="field-note">
        {isMinor
          ? 'Your learner account is a student account.'
          : 'Choose everything that describes you. You can select more than one.'}
      </p>

      {rolesLoading && <p className="field-note">Loading roles...</p>}
      {rolesError && <p className="auth-error">Could not load roles: {rolesError}</p>}

      <div className="choice-list">
        {visible.map((role) => (
          <button
            key={role.code}
            type="button"
            className="choice-card"
            aria-pressed={selected.includes(role.code)}
            onClick={() => toggle(role.code)}
          >
            <span className="choice-title">{role.label}</span>
            {ROLE_DESCRIPTIONS[role.code] && (
              <span className="choice-note">{ROLE_DESCRIPTIONS[role.code]}</span>
            )}
          </button>
        ))}
      </div>

      {error && <p className="auth-error" role="alert">{error}</p>}

      <div className="step-actions">
        <button type="button" className="secondary-button" onClick={onBack}>
          Back
        </button>
        <button type="button" onClick={handleContinue}>
          Continue
        </button>
      </div>
    </>
  );
}