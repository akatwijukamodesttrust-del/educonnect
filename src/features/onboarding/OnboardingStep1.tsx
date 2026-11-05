import { useState, type FormEvent } from 'react';
import { z } from 'zod';
import type { AccountType } from './OnboardingStep0';
import type { District } from './useDistricts';
import './onboarding.css';

export type SharedDetails = {
  fullName: string;
  districtId: number | null;
  phone: string;
  whatsapp: string;
};

export type ValidDetails = {
  fullName: string;
  districtId: number;
  phone: string;
  whatsapp: string;
};

const PHONE_PATTERN = /^\+?[0-9 ]{7,20}$/;

function buildSchema(isMinor: boolean) {
  return z
    .object({
      fullName: z
        .string()
        .trim()
        .min(2, 'Enter your full name (at least 2 characters).')
        .max(120, 'Full name must be 120 characters or fewer.'),
      districtId: z.number().nullable(),
      phone: z.string().trim(),
      whatsapp: z.string().trim(),
    })
    .superRefine((data, ctx) => {
      if (data.districtId === null) {
        ctx.addIssue({ code: 'custom', message: 'Choose your district.', path: ['districtId'] });
      }
      if (!isMinor) {
        if (data.phone === '') {
          ctx.addIssue({ code: 'custom', message: 'Enter your phone number.', path: ['phone'] });
        } else if (!PHONE_PATTERN.test(data.phone)) {
          ctx.addIssue({ code: 'custom', message: 'Enter a valid phone number (digits, optional +).', path: ['phone'] });
        }
        if (data.whatsapp !== '' && !PHONE_PATTERN.test(data.whatsapp)) {
          ctx.addIssue({ code: 'custom', message: 'Enter a valid WhatsApp number (digits, optional +).', path: ['whatsapp'] });
        }
      }
    });
}

function groupByRegion(districts: District[]): [string, District[]][] {
  const map = new Map<string, District[]>();
  for (const d of districts) {
    const list = map.get(d.region) ?? [];
    list.push(d);
    map.set(d.region, list);
  }
  return Array.from(map.entries());
}

type Props = {
  accountType: AccountType | null;
  details: SharedDetails;
  onChange: (details: SharedDetails) => void;
  districts: District[];
  districtsLoading: boolean;
  districtsError: string | null;
  onBack: () => void;
  onContinue: (details: ValidDetails) => void;
};

export function OnboardingStep1({
  accountType,
  details,
  onChange,
  districts,
  districtsLoading,
  districtsError,
  onBack,
  onContinue,
}: Props) {
  const isMinor = accountType === 'learner_minor';
  const [error, setError] = useState<string | null>(null);

  function update<K extends keyof SharedDetails>(key: K, value: SharedDetails[K]) {
    onChange({ ...details, [key]: value });
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const parsed = buildSchema(isMinor).safeParse(details);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    if (parsed.data.districtId === null) return;

    onContinue({
      fullName: parsed.data.fullName,
      districtId: parsed.data.districtId,
      phone: isMinor ? '' : parsed.data.phone,
      whatsapp: isMinor ? '' : parsed.data.whatsapp,
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <h1>Your details</h1>

      <label>
        Full name
        <input
          autoComplete="name"
          value={details.fullName}
          onChange={(e) => update('fullName', e.target.value)}
        />
      </label>

      <label>
        District
        <select
          value={details.districtId ?? ''}
          disabled={districtsLoading || districtsError !== null}
          onChange={(e) => update('districtId', e.target.value === '' ? null : Number(e.target.value))}
        >
          <option value="">{districtsLoading ? 'Loading districts...' : 'Choose a district'}</option>
          {groupByRegion(districts).map(([region, list]) => (
            <optgroup key={region} label={region}>
              {list.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      {districtsError && <p className="auth-error">Could not load districts: {districtsError}</p>}

      {isMinor ? (
        <p className="field-note">We don&apos;t need a phone number for a learner account.</p>
      ) : (
        <>
          <label>
            Phone number
            <input
              type="tel"
              autoComplete="tel"
              value={details.phone}
              onChange={(e) => update('phone', e.target.value)}
            />
          </label>
          <label>
            WhatsApp number (optional)
            <input
              type="tel"
              autoComplete="tel"
              value={details.whatsapp}
              onChange={(e) => update('whatsapp', e.target.value)}
            />
          </label>
        </>
      )}

      {error && <p className="auth-error" role="alert">{error}</p>}

      <div className="step-actions">
        <button type="button" className="secondary-button" onClick={onBack}>
          Back
        </button>
        <button type="submit">Continue</button>
      </div>
    </form>
  );
}