# EDUCONNECT Progress

Last updated: after onboarding Step 3 was committed.

## Completed

- Phase 1: Project audit and foundation. Vite, React, TypeScript, Git and GitHub.
- Phase 3 (partial): Supabase connected. Migrations 0001 to 0004 applied. RLS tests pass. Column-level grants verified.
- Phase 4: Authentication. Email sign-up with verification, login, logout, protected routes, forgot password, reset password, Continue with Google (Google OAuth app still in Testing status), clear messages for wrong password and existing accounts.
- Onboarding:
  - Step 0: account type (learner under 18, guardian, adult professional).
  - Step 1: full name, district (all four regions), phone and WhatsApp for adults only.
  - Step 2: multi-role selection. Admin and general hidden. Under-18 limited to student.
  - Step 3: role-specific forms, saved in one call to `complete_onboarding`.
  - Dashboard requires onboarding to be complete. Incomplete accounts go to `/onboarding`.

## Database migrations

- 0001_profiles_roles: roles, profiles, user_roles, sign-up trigger, RLS.
- 0002_onboarding: new roles, regions and districts (Central), private contacts, guardian links, role profile tables, `complete_onboarding`.
- 0003_uniform_roles_and_mdd_label: uniform roles, MDD label.
- 0004_all_regions_districts: districts for Eastern, Northern and Western regions, and the rest of Central. Verify against UBOS before launch.

## In progress

- Phase 5: profile page at `/settings/profile` (username, full name, bio).

## Next

1. Guardian link flow: a parent requests a link to a learner, and the learner's account is confirmed through it.
2. Restriction enforcement in the database: messaging and public listing must check guardian links through RLS, not only in the interface.
3. Messaging, search, marketplace, jobs, admin and analytics, per the master specification.

## Open decisions and risks

- Minor status is self-declared. The database cannot verify age. Add a stronger check before launch.
- Under-18 rule: learners can sign in, browse and build a profile. Their profile is private by default. Until a guardian confirms the link, no adult can message them, and they do not appear in public search or public teacher and tutor lists.
- Consent wording needs legal review under Uganda's Data Protection and Privacy Act 2019.
- Google OAuth app must be published before public launch.
- Separate development and production Supabase projects are needed before real users sign up.
- Vite port changes (5173 to 5176). Supabase and Google redirect settings must match the port in use.

## Launch checklist

- [ ] Separate development and production Supabase projects
- [ ] Publish the Google OAuth app
- [ ] Legal review of consent wording
- [ ] Verify district list against UBOS
- [ ] Guardian link flow complete
- [ ] Restrictions enforced in RLS
- [ ] Hosting on Cloudflare Pages, with production Supabase redirect URLs
- [ ] Docs completed: SRS, DATABASE, API, SECURITY, DEPLOYMENT