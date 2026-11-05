# EDUCONNECT Progress

Last updated: after the guardian link flow was tested and committed.

## Completed

- Phase 1: Project audit and foundation. Vite, React, TypeScript, Git and GitHub.
- Phase 3 (partial): Supabase connected. Migrations 0001 to 0005 applied. RLS tests pass. Column-level grants verified.
- Phase 4: Authentication. Email sign-up with verification, login, logout, protected routes, forgot password, reset password, Continue with Google (Google OAuth app still in Testing status), clear messages for wrong password and existing accounts.
- Onboarding:
  - Step 0: account type (learner under 18, guardian, adult professional).
  - Step 1: full name, district (all four regions), phone and WhatsApp for adults only.
  - Step 2: multi-role selection. Admin and general hidden. Under-18 limited to student.
  - Step 3: role-specific forms, saved in one call to `complete_onboarding`.
  - Dashboard requires onboarding to be complete. Incomplete accounts go to `/onboarding`.
- Profile page (`/settings/profile`): username (optional), full name, bio. Database limits updates to these columns.
- Guardian link flow (tested end to end):
  - Learner generates a 6-digit code at `/settings/guardian`. Codes are hashed, expire after 24 hours and work once.
  - Parent enters the code at `/settings/link-child`. This creates a pending link.
  - Admin confirms or rejects pending links at `/admin/verification`. Every decision is written to `admin_actions`.
  - Only a confirmed link sets `is_restricted_minor` to false.
- Admin role: granted once, manually, in the SQL Editor. Never granted through sign-up or the browser.

## Database migrations

- 0001_profiles_roles: roles, profiles, user_roles, sign-up trigger, RLS.
- 0002_onboarding: new roles, regions and districts (Central), private contacts, guardian links, role profile tables, `complete_onboarding`.
- 0003_uniform_roles_and_mdd_label: uniform roles, MDD label.
- 0004_all_regions_districts: districts for all four regions. Verify against UBOS before launch.
- 0005_guardian_links: guardian link codes, admin audit log, request and confirm functions, `is_restricted_minor`.

## Next

1. Messaging, with `is_restricted_minor` enforced in its RLS policies from the start.
2. Search and public listings, which must also exclude restricted learners in the database.
3. Marketplace, jobs, internships, admin dashboard and analytics, per the master specification.

## Open decisions and risks

- Minor status is self-declared. The database cannot verify age. Add a stronger check before launch.
- Under-18 rule: learners can sign in, browse and build a profile. Their profile is private by default. Until a guardian link is confirmed by an admin, no adult can message them, and they do not appear in public search or public teacher and tutor lists.
- Link codes have no attempt limit yet. A 6-digit code can be guessed with enough tries. Add an attempt limit and an edge rate limit before launch.
- Testing shortcut: the parent role was granted manually to a test account. Real parent accounts must get the role from onboarding only.
- Built-in auth email is rate limited. Configure custom SMTP before launch.
- Consent wording needs legal review under Uganda's Data Protection and Privacy Act 2019.
- Google OAuth app must be published before public launch.
- Separate development and production Supabase projects are needed before real users sign up.
- Vite port changes (5173 to 5176). Supabase and Google redirect settings must match the port in use.

## Launch checklist

- [ ] Separate development and production Supabase projects
- [ ] Publish the Google OAuth app
- [ ] Legal review of consent wording
- [ ] Verify district list against UBOS
- [ ] Attempt limit on link codes
- [ ] Custom SMTP for auth emails
- [ ] Messaging and search enforce restrictions in RLS
- [ ] Minor status verification
- [ ] Hosting on Cloudflare Pages, with production Supabase redirect URLs
- [ ] Docs completed: SRS, DATABASE, API, SECURITY, DEPLOYMENT