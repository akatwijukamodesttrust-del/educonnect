// Roles that are never shown in the onboarding selection.
// admin is assigned only by a trusted server process; general is assigned automatically.
export const HIDDEN_ROLES = ['admin', 'general'];

// Under-18 learners can choose only these roles.
export const MINOR_ROLES = ['student'];

// Plain-language descriptions shown under each role label.
export const ROLE_DESCRIPTIONS: Record<string, string> = {
  teacher: 'You teach in a school or institution.',
  tutor: 'You provide private or group tutoring.',
  student: 'You are a learner.',
  parent: 'You are a parent or guardian of a learner.',
  intern: 'You are a student teacher or intern looking for placements.',
  education_professional: 'You work in education management, curriculum or support.',
  content_creator: 'You create educational content.',
  researcher: 'You do education research.',
  business: 'You sell products or services to education.',
  school: 'You represent a school or institution.',
  stationery_dealer: 'You sell stationery and school supplies.',
  lab_supplier: 'You supply lab equipment, consumables and approved specimens.',
  school_transport: 'You provide transport for schools.',
  study_trip_organizer: 'You organise study trips for schools.',
  school_mdd_coach: 'You coach Music, Dance and Drama for schools.',
  school_sports_coach: 'You coach sports for schools.',
  career_expert: 'You guide learners on careers and pathways.',
  school_uniform_supplier: 'You supply school uniforms.',
  school_uniform_maker: 'You make school uniforms.',
};