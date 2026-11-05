import { EDUCATION_LEVELS, EMPLOYMENT_OPTIONS, TEACHING_MODES } from './options';

export type TeacherForm = {
  subjects: string[];
  qualifications: string;
  yearsExperience: string;
  currentSchool: string;
  employmentStatus: string;
  willingToRelocate: boolean;
};

export type TutorForm = {
  subjects: string[];
  educationLevels: string[];
  teachingMode: string;
  areasServed: string;
  availability: string;
  priceMin: string;
  priceMax: string;
};

export type StudentForm = {
  educationLevel: string;
  schoolName: string;
  subjectsOfInterest: string[];
  learningGoals: string;
};

export type InternForm = {
  programme: string;
  institution: string;
  skills: string;
  placementDistrictIds: number[];
  availability: string;
};

export type ExtraForm = { description: string; website: string };

export type RoleForms = {
  teacher: TeacherForm;
  tutor: TutorForm;
  student: StudentForm;
  intern: InternForm;
  extra: Record<string, ExtraForm>;
};

export const EMPTY_EXTRA: ExtraForm = { description: '', website: '' };

export const EMPTY_FORMS: RoleForms = {
  teacher: {
    subjects: [],
    qualifications: '',
    yearsExperience: '',
    currentSchool: '',
    employmentStatus: 'open_to_employment',
    willingToRelocate: false,
  },
  tutor: {
    subjects: [],
    educationLevels: [],
    teachingMode: 'both',
    areasServed: '',
    availability: '',
    priceMin: '',
    priceMax: '',
  },
  student: {
    educationLevel: '',
    schoolName: '',
    subjectsOfInterest: [],
    learningGoals: '',
  },
  intern: {
    programme: '',
    institution: '',
    skills: '',
    placementDistrictIds: [],
    availability: '',
  },
  extra: {},
};

const URL_PATTERN = /^https?:\/\/[^\s]+\.[^\s]+$/;
const WHOLE_NUMBER = /^\d+$/;
const LEVEL_VALUES = EDUCATION_LEVELS.map((l) => l.value);
const MODE_VALUES = TEACHING_MODES.map((m) => m.value);
const EMPLOYMENT_VALUES = EMPLOYMENT_OPTIONS.map((e) => e.value);

type Result =
  | { ok: true; roleData: Record<string, unknown> }
  | { ok: false; error: string };

function fail(error: string): Result {
  return { ok: false, error };
}

function splitList(text: string): string[] {
  return text
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

// Checks every selected role's form and builds the p_role_data object for complete_onboarding.
export function validateAndBuild(forms: RoleForms, roleCodes: string[], isMinor: boolean): Result {
  if (isMinor && roleCodes.some((code) => code !== 'student')) {
    return fail('Learners under 18 can only choose the student role.');
  }

  const roleData: Record<string, unknown> = {};

  for (const code of roleCodes) {
    if (code === 'teacher') {
      const t = forms.teacher;
      if (t.subjects.length === 0) return fail('Choose at least one subject you teach (Teacher).');
      if (t.qualifications.trim().length < 2) return fail('Enter your main qualification (Teacher).');
      if (t.yearsExperience === '' || !WHOLE_NUMBER.test(t.yearsExperience) || Number(t.yearsExperience) > 60) {
        return fail('Years of experience must be a whole number from 0 to 60 (Teacher).');
      }
      if (!EMPLOYMENT_VALUES.includes(t.employmentStatus)) return fail('Choose an employment status (Teacher).');

      roleData.teacher = {
        subjects: t.subjects,
        qualifications: t.qualifications.trim(),
        years_experience: Number(t.yearsExperience),
        current_school: t.currentSchool.trim(),
        employment_status: t.employmentStatus,
        willing_to_relocate: t.willingToRelocate,
      };
    }

    if (code === 'tutor') {
      const t = forms.tutor;
      if (t.subjects.length === 0) return fail('Choose at least one subject you tutor (Tutor).');
      if (t.educationLevels.length === 0) return fail('Choose at least one education level you tutor (Tutor).');
      if (!MODE_VALUES.includes(t.teachingMode)) return fail('Choose how you tutor (Tutor).');
      if (t.priceMin !== '' && !WHOLE_NUMBER.test(t.priceMin)) return fail('Minimum price must be a whole number (Tutor).');
      if (t.priceMax !== '' && !WHOLE_NUMBER.test(t.priceMax)) return fail('Maximum price must be a whole number (Tutor).');
      if (t.priceMin !== '' && t.priceMax !== '' && Number(t.priceMax) < Number(t.priceMin)) {
        return fail('Maximum price cannot be lower than minimum price (Tutor).');
      }

      roleData.tutor = {
        subjects: t.subjects,
        education_levels: t.educationLevels.filter((l) => LEVEL_VALUES.includes(l)),
        teaching_mode: t.teachingMode,
        areas_served: t.areasServed.trim(),
        availability: t.availability.trim(),
        price_min: t.priceMin === '' ? null : Number(t.priceMin),
        price_max: t.priceMax === '' ? null : Number(t.priceMax),
      };
    }

    if (code === 'student') {
      const s = forms.student;
      if (!LEVEL_VALUES.includes(s.educationLevel)) return fail('Choose your education level (Student).');

      roleData.student = {
        education_level: s.educationLevel,
        school_name: s.schoolName.trim(),
        subjects_of_interest: s.subjectsOfInterest,
        learning_goals: s.learningGoals.trim(),
      };
    }

    if (code === 'intern') {
      const i = forms.intern;
      if (i.programme.trim().length < 2) return fail('Enter your academic programme (Intern).');
      if (i.institution.trim().length < 2) return fail('Enter your institution (Intern).');
      if (i.placementDistrictIds.length === 0) return fail('Choose at least one preferred placement district (Intern).');

      roleData.intern = {
        programme: i.programme.trim(),
        institution: i.institution.trim(),
        skills: splitList(i.skills),
        placement_district_ids: i.placementDistrictIds,
        availability: i.availability.trim(),
      };
    }

    if (!['teacher', 'tutor', 'student', 'intern'].includes(code)) {
      const e = forms.extra[code] ?? EMPTY_EXTRA;
      const website = e.website.trim();
      if (website !== '' && !URL_PATTERN.test(website)) {
        return fail('Enter a full website address starting with https:// (or leave it empty).');
      }
      if (e.description.length > 500) return fail('Description must be 500 characters or fewer.');

      roleData[code] = {
        description: e.description.trim(),
        website,
      };
    }
  }

  return { ok: true, roleData };
}