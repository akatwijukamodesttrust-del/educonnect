import './onboarding.css';

export type AccountType = 'learner_minor' | 'guardian' | 'adult_professional';

const CHOICES: { value: AccountType; title: string; note: string }[] = [
  {
    value: 'learner_minor',
    title: 'A learner under 18',
    note: 'Student account. Messaging and public listing unlock once a parent or guardian confirms.',
  },
  {
    value: 'guardian',
    title: 'A parent or guardian',
    note: 'Follow your child\u2019s learning and confirm their account.',
  },
  {
    value: 'adult_professional',
    title: 'An adult or professional',
    note: 'Teachers, tutors, schools, businesses, service providers and other adults.',
  },
];

type Props = {
  value: AccountType | null;
  onChange: (value: AccountType) => void;
  onContinue: () => void;
};

export function OnboardingStep0({ value, onChange, onContinue }: Props) {
  return (
    <>
      <h1>Who is signing up?</h1>
      <div className="choice-list">
        {CHOICES.map((choice) => (
          <button
            key={choice.value}
            type="button"
            className="choice-card"
            aria-pressed={value === choice.value}
            onClick={() => onChange(choice.value)}
          >
            <span className="choice-title">{choice.title}</span>
            <span className="choice-note">{choice.note}</span>
          </button>
        ))}
      </div>
      <div className="step-actions">
        <button type="button" disabled={value === null} onClick={onContinue}>
          Continue
        </button>
      </div>
    </>
  );
}