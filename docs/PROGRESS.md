# EDUCONNECT Progress

Last updated: after messaging was tested end to end.

## Completed

- Phase 1: Project audit and foundation. Vite, React, TypeScript, Git and GitHub.
- Phase 3 (partial): Supabase connected. Migrations 0001 to 0006 applied. RLS tests pass. Column-level grants verified.
- Phase 4: Authentication. Email sign-up with verification, login, logout, protected routes, forgot password, reset password, Continue with Google, clear messages for wrong password and existing accounts.
- Onboarding: account type (learner under 18, guardian, adult professional), shared details, multi-role selection, role-specific forms, saved in one call to `complete_onboarding`.
- Profile page (`/settings/profile`): username (optional), full name, bio.
- Guardian link flow: learner generates a hashed, single-use, 24-hour code. Parent requests the link. Admin confirms or rejects at `/admin/verification`. Every decision is logged in `admin_actions`.
- Messaging (`/messages`): one-to-one conversations, read status, blocking, reporting, and admin review at `/admin/reports`.
  - Child-safety rules enforced in the database by `can_contact`: unconfirmed learners under 18 cannot message anyone, a learner can message only their confirmed guardian, and two adults can message each other unless blocked.
  - Unconfirmed learners are hidden from public profile reads and from username lookup.
  - All seven messaging tests passed, including the privacy check for an unconfirmed learner.

## Database migrations

- 0001_profiles_roles: roles, profiles, user_roles, sign-up trigger, RLS.
- 0002_onboarding: new roles, regions and districts (Central), private contacts, guardian links, role profile tables, `complete_onboarding`.
- 0003_uniform_roles_and_mdd_label: uniform roles, MDD label.
- 0004_all_regions_districts: districts for all four regions. Verify against UBOS before launch.
- 0005_guardian_links: link codes, admin audit log, request and confirm functions, `is_restricted_minor`.
- 0006_messaging: conversations, messages, blocks, reports, `can_contact`, profile privacy policies, admin report review.

## Next

1. Search and public listings: must exclude restricted learners in the database, as messaging does.
2. Marketplace, jobs, internships, admin dashboard and analytics, per the master specification.
3. Hosting and deployment (Phase 15).

## Open decisions and risks

- Test accounts live in the project labelled PRODUCTION. Move development to a separate Supabase project before real users sign up.
- Link codes have no attempt limit. Add one in the database and at the edge.
- Built-in auth email is rate limited. Configure custom SMTP before launch.
- The parent-role manual grant was a testing shortcut. Real parent accounts must get the role from onboarding only.
- Minor status is self-declared. The database cannot verify age.
- Admins can read reported message content. The privacy notice must say so.
- Consent wording needs legal review under Uganda's Data Protection and Privacy Act 2019.
- Google OAuth app must be published before public launch.
- Vite port changes (5173 to 5176). Supabase and Google redirect settings must match the port in use.

## Launch checklist

- [ ] Separate development and production Supabase projects
- [ ] Publish the Google OAuth app
- [ ] Legal review of consent wording and privacy notice
- [ ] Verify district list against UBOS
- [ ] Attempt limit on link codes
- [ ] Custom SMTP for auth emails
- [ ] Search and listings exclude restricted learners in RLS
- [ ] Minor status verification
- [ ] Hosting on Cloudflare Pages, with production Supabase redirect URLs
- [ ] Docs completed: SRS, DATABASE, API, SECURITY, DEPLOYMENT