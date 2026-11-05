export const SUBJECTS = [
  'Mathematics', 'English', 'Biology', 'Chemistry', 'Physics', 'Geography', 'History',
  'Religious Education', 'Agriculture', 'Computer Studies', 'Literature', 'Kiswahili',
  'Luganda', 'French', 'Music, Dance and Drama', 'Physical Education', 'Art and Design',
  'Economics', 'Commerce', 'Entrepreneurship', 'Technical Drawing', 'Other',
];

export const SUBJECT_OPTIONS = SUBJECTS.map((s) => ({ value: s, label: s }));

export const EDUCATION_LEVELS = [
  { value: 'nursery', label: 'Nursery' },
  { value: 'primary', label: 'Primary' },
  { value: 'o_level', label: 'O-Level (S1 to S4)' },
  { value: 'a_level', label: 'A-Level (S5 and S6)' },
  { value: 'tertiary', label: 'Tertiary or university' },
  { value: 'adult', label: 'Adult learner' },
];

export const TEACHING_MODES = [
  { value: 'online', label: 'Online' },
  { value: 'physical', label: 'In person' },
  { value: 'both', label: 'Online and in person' },
];

export const EMPLOYMENT_OPTIONS = [
  { value: 'open_to_employment', label: 'Open to employment' },
  { value: 'employed_open', label: 'Employed but open to opportunities' },
  { value: 'employed_not_looking', label: 'Employed and not currently looking' },
];