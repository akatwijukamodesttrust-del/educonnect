import type { ExtraForm, InternForm, RoleForms, StudentForm, TeacherForm, TutorForm } from './onboardingForms';
import { EMPTY_EXTRA } from './onboardingForms';
import { EDUCATION_LEVELS, EMPLOYMENT_OPTIONS, SUBJECT_OPTIONS, TEACHING_MODES } from './options';
import type { District } from './useDistricts';
import './onboarding.css';

function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

type Option = { value: string; label: string };

function ChipGroup({
  options,
  selected,
  onToggle,
}: {
  options: Option[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <div className="chip-list">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className="chip"
          aria-pressed={selected.includes(o.value)}
          onClick={() => onToggle(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function TeacherSection({ value, onChange }: { value: TeacherForm; onChange: (v: TeacherForm) => void }) {
  return (
    <>
      <span className="field-note">Subjects you teach</span>
      <ChipGroup
        options={SUBJECT_OPTIONS}
        selected={value.subjects}
        onToggle={(s) => onChange({ ...value, subjects: toggle(value.subjects, s) })}
      />
      <label>
        Main qualification
        <input value={value.qualifications} onChange={(e) => onChange({ ...value, qualifications: e.target.value })} />
      </label>
      <label>
        Years of experience
        <input inputMode="numeric" value={value.yearsExperience} onChange={(e) => onChange({ ...value, yearsExperience: e.target.value })} />
      </label>
      <label>
        Current school (optional)
        <input value={value.currentSchool} onChange={(e) => onChange({ ...value, currentSchool: e.target.value })} />
      </label>
      <label>
        Employment status
        <select value={value.employmentStatus} onChange={(e) => onChange({ ...value, employmentStatus: e.target.value })}>
          {EMPLOYMENT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </label>
      <label className="checkbox-row">
        <input
          type="checkbox"
          checked={value.willingToRelocate}
          onChange={(e) => onChange({ ...value, willingToRelocate: e.target.checked })}
        />
        Willing to relocate
      </label>
    </>
  );
}

function TutorSection({ value, onChange }: { value: TutorForm; onChange: (v: TutorForm) => void }) {
  return (
    <>
      <span className="field-note">Subjects you tutor</span>
      <ChipGroup
        options={SUBJECT_OPTIONS}
        selected={value.subjects}
        onToggle={(s) => onChange({ ...value, subjects: toggle(value.subjects, s) })}
      />
      <span className="field-note">Education levels you tutor</span>
      <ChipGroup
        options={EDUCATION_LEVELS}
        selected={value.educationLevels}
        onToggle={(l) => onChange({ ...value, educationLevels: toggle(value.educationLevels, l) })}
      />
      <label>
        Teaching mode
        <select value={value.teachingMode} onChange={(e) => onChange({ ...value, teachingMode: e.target.value })}>
          {TEACHING_MODES.map((m) => (
            <option key={m.value} value={m.value}>{m.label}</option>
          ))}
        </select>
      </label>
      <label>
        Areas served (optional)
        <input value={value.areasServed} onChange={(e) => onChange({ ...value, areasServed: e.target.value })} />
      </label>
      <label>
        Availability (optional)
        <input placeholder="e.g. Weekday evenings, Saturdays" value={value.availability} onChange={(e) => onChange({ ...value, availability: e.target.value })} />
      </label>
      <div className="price-row">
        <label>
          Minimum price (UGX, optional)
          <input inputMode="numeric" value={value.priceMin} onChange={(e) => onChange({ ...value, priceMin: e.target.value })} />
        </label>
        <label>
          Maximum price (UGX, optional)
          <input inputMode="numeric" value={value.priceMax} onChange={(e) => onChange({ ...value, priceMax: e.target.value })} />
        </label>
      </div>
    </>
  );
}

function StudentSection({ value, onChange }: { value: StudentForm; onChange: (v: StudentForm) => void }) {
  return (
    <>
      <label>
        Education level
        <select value={value.educationLevel} onChange={(e) => onChange({ ...value, educationLevel: e.target.value })}>
          <option value="">Choose a level</option>
          {EDUCATION_LEVELS.map((l) => (
            <option key={l.value} value={l.value}>{l.label}</option>
          ))}
        </select>
      </label>
      <label>
        School (optional)
        <input value={value.schoolName} onChange={(e) => onChange({ ...value, schoolName: e.target.value })} />
      </label>
      <span className="field-note">Subjects you are interested in</span>
      <ChipGroup
        options={SUBJECT_OPTIONS}
        selected={value.subjectsOfInterest}
        onToggle={(s) => onChange({ ...value, subjectsOfInterest: toggle(value.subjectsOfInterest, s) })}
      />
      <label>
        Learning goals (optional)
        <textarea value={value.learningGoals} onChange={(e) => onChange({ ...value, learningGoals: e.target.value })} />
      </label>
    </>
  );
}

function InternSection({
  value,
  onChange,
  districts,
}: {
  value: InternForm;
  onChange: (v: InternForm) => void;
  districts: District[];
}) {
  return (
    <>
      <label>
        Academic programme
        <input value={value.programme} onChange={(e) => onChange({ ...value, programme: e.target.value })} />
      </label>
      <label>
        Institution
        <input value={value.institution} onChange={(e) => onChange({ ...value, institution: e.target.value })} />
      </label>
      <label>
        Skills (separate with commas)
        <input placeholder="e.g. Lesson planning, Microsoft Excel" value={value.skills} onChange={(e) => onChange({ ...value, skills: e.target.value })} />
      </label>
      <label>
        Preferred placement districts (hold Ctrl or Cmd to pick several)
        <select
          multiple
          size={6}
          value={value.placementDistrictIds.map(String)}
          onChange={(e) =>
            onChange({
              ...value,
              placementDistrictIds: Array.from(e.target.selectedOptions).map((o) => Number(o.value)),
            })
          }
        >
          {districts.map((d) => (
            <option key={d.id} value={d.id}>{d.name} ({d.region})</option>
          ))}
        </select>
      </label>
      <label>
        Availability (optional)
        <input value={value.availability} onChange={(e) => onChange({ ...value, availability: e.target.value })} />
      </label>
    </>
  );
}

function ExtraSection({ value, onChange }: { value: ExtraForm; onChange: (v: ExtraForm) => void }) {
  return (
    <>
      <label>
        Short description (optional)
        <textarea
          placeholder="What you do, who you serve, and where"
          value={value.description}
          onChange={(e) => onChange({ ...value, description: e.target.value })}
        />
      </label>
      <label>
        Website (optional)
        <input placeholder="https://" value={value.website} onChange={(e) => onChange({ ...value, website: e.target.value })} />
      </label>
    </>
  );
}

type Props = {
  roleCodes: string[];
  labels: Record<string, string>;
  forms: RoleForms;
  onChange: (forms: RoleForms) => void;
  districts: District[];
  submitting: boolean;
  error: string | null;
  onBack: () => void;
  onFinish: () => void;
};

export function OnboardingStep3({
  roleCodes,
  labels,
  forms,
  onChange,
  districts,
  submitting,
  error,
  onBack,
  onFinish,
}: Props) {
  function renderSection(code: string) {
    switch (code) {
      case 'teacher':
        return <TeacherSection value={forms.teacher} onChange={(v) => onChange({ ...forms, teacher: v })} />;
      case 'tutor':
        return <TutorSection value={forms.tutor} onChange={(v) => onChange({ ...forms, tutor: v })} />;
      case 'student':
        return <StudentSection value={forms.student} onChange={(v) => onChange({ ...forms, student: v })} />;
      case 'intern':
        return (
          <InternSection value={forms.intern} onChange={(v) => onChange({ ...forms, intern: v })} districts={districts} />
        );
      default:
        return (
          <ExtraSection
            value={forms.extra[code] ?? EMPTY_EXTRA}
            onChange={(v) => onChange({ ...forms, extra: { ...forms.extra, [code]: v } })}
          />
        );
    }
  }

  return (
    <>
      <h1>Your profile details</h1>
      <p className="field-note">Fill in one section for each role you chose.</p>

      {roleCodes.map((code) => (
        <section className="role-section" key={code}>
          <h2>{labels[code] ?? code}</h2>
          {renderSection(code)}
        </section>
      ))}

      {error && <p className="auth-error" role="alert">{error}</p>}

      <div className="step-actions">
        <button type="button" className="secondary-button" onClick={onBack} disabled={submitting}>
          Back
        </button>
        <button type="button" onClick={onFinish} disabled={submitting}>
          {submitting ? 'Saving...' : 'Finish'}
        </button>
      </div>
    </>
  );
}