# EDUCONNECT Progress

Last updated: after the marketplace, admin listing controls and dashboard links (migrations 0011 to 0014).

## Completed

- Phase 1: Project audit and foundation. Vite, React, TypeScript, Git and GitHub.
- Phase 3 (partial): Supabase connected. Migrations 0001 to 0015 applied. RLS and function tests pass. Column-level grants verified.
- Phase 4: Authentication. Email sign-up with verification, login, logout, protected routes, forgot password, reset password, Continue with Google, clear messages for wrong password and existing accounts.
- Onboarding: account type (learner under 18, guardian, adult professional), shared details, multi-role selection, role-specific forms, saved in one call to `complete_onboarding`.
- Profile page (`/settings/profile`): username (optional), full name, bio.
- Guardian link flow: learner generates a hashed, single-use, 24-hour code. Parent requests the link. Admin confirms or rejects at `/admin/verification`. Every decision is logged in `admin_actions`.
- Guardian link code attempt limit: wrong codes are recorded per account. After 5 wrong codes in an hour, or 10 in 24 hours, further attempts are refused. The parent link page shows a message for success, wrong or expired code, and too many attempts.
- Messaging (`/messages`): one-to-one conversations, read status, blocking, reporting, and admin review at `/admin/reports`.
  - Child-safety rules enforced in the database by `can_contact`: unconfirmed learners under 18 cannot message anyone, a learner can message only their confirmed guardian, and two adults can message each other unless blocked.
  - Unconfirmed learners are hidden from public profile reads and from username lookup.
  - All seven messaging tests passed, including the privacy check for an unconfirmed learner.
- People search (`/search`): `search_people` excludes restricted learners, blocked pairs and the signed-in user, and shows no district for minors. The Message button appears only when `can_message_person` allows contact.
- Public profiles (`/u/:username`): `get_public_profile` returns only safe fields (name, username, bio, subjects) and returns nothing for hidden accounts. School name and district are never shown for learners. All seven checks passed.
- Marketplace v1 (text listings, enquiries through messaging, no payments):
  - Browse and search (`/marketplace`) with category, type and district filters. Listing detail (`/marketplace/:id`) with Message seller and Report buttons.
  - Only active, onboarded adults holding a supplier role (stationery dealer, lab supplier, uniform supplier or maker, school transport, study trip organizer, business, school) can sell. Learners under 18 never can. Maximum 20 active listings per seller.
  - Sellers create listings (`/marketplace/new`), manage them (`/marketplace/mine`: publish, mark sold, end, reactivate) and edit them (`/marketplace/:id/edit`).
  - Products can show whether the seller delivers (migration 0012).
  - Pictures (migration 0013): up to 5 per listing in a public Supabase Storage bucket. The browser resizes each picture and re-encodes it as JPEG before upload, which also removes location data. Sellers upload only into their own folder. Pictures show uncropped in their own proportions, with a cover picture on browse cards.
  - Admin controls (migration 0014): verified orange tick (removed automatically if the seller changes the title, description, price or type), internal flag with a note, suspend with a reason shown to the seller, restore, and permanent delete with a reason. Every action is logged in `admin_actions`. Suspended and hidden listings are locked for the seller and invisible to the public.
  - Admin pages: `/admin/listings` (search, filters, actions) and `/admin/listing-reports` (dismiss or hide).
  - Marketplace tests passed: `marketplace_tests.sql`, `marketplace_delivery_tests.sql`, `listing_images_tests.sql`, `admin_listing_controls_tests.sql`.
- Dashboard links: Explore links for everyone, Selling links for people who can sell, Administration links for admins.

## Database migrations

- 0001_profiles_roles: roles, profiles, user_roles, sign-up trigger, RLS.
- 0002_onboarding: new roles, regions and districts (Central), private contacts, guardian links, role profile tables, `complete_onboarding`.
- 0003_uniform_roles_and_mdd_label: uniform roles, MDD label.
- 0004_all_regions_districts: districts for all four regions. Verify against UBOS before launch.
- 0005_guardian_links: link codes, admin audit log, request and confirm functions, `is_restricted_minor`.
- 0006_messaging: conversations, messages, blocks, reports, `can_contact`, profile privacy policies, admin report review.
- 0007_search_people: `search_people`, excluding restricted learners and blocked pairs.
- 0008_can_message_person: `can_message_person` for the Message button in search.
- 0009_get_public_profile: `get_public_profile(username)`, safe fields only.
- 0010_guardian_code_attempt_limit: `guardian_link_attempts` table and a new `request_guardian_link` that returns ok, invalid or locked.
- 0011_marketplace: categories, listings, listing reports, `can_sell`, seller functions, public search and detail reads, report and admin review functions.
- 0012_listing_delivery: delivery flag on product listings.
- 0013_listing_images: `listing-images` bucket and storage rules, `listing_images` table, add, remove and cover functions, picture fields in the reads.
- 0014_admin_listing_controls: verified, flag and suspend columns, `suspended` status, admin list, flag, suspend, restore, verify and delete functions, admin delete rule for picture files.
- 0015_suspend_closes_reports: suspending a listing also closes its open reports (deleting already removes them).

## Next

1. Homepage with the logo and a live listings feed, then hosting on Cloudflare Pages, reactions and comments, a personalised feed, sharing with link previews, and Cloudflare R2 for pictures.
2. Schools and businesses directory: organizations, owners and staff, admin verification before public listing, link listings through `organization_id`. Learners under 18 can never be members.
3. Jobs and internships.
4. Remaining launch blockers (see checklist), including custom SMTP for auth emails.
5. Hosting and deployment (Phase 15).

## Open decisions and risks

- Test accounts live in the project labelled PRODUCTION. Move development to a separate Supabase project before real users sign up.
- Link code attempts are limited in the database only. Add a limit at the edge (Cloudflare) as well.
- Built-in auth email is rate limited. Configure custom SMTP before launch.
- The parent-role manual grant was a testing shortcut. Real parent accounts must get the role from onboarding only.
- Minor status is self-declared. The database cannot verify age.
- Admins can read reported message content. The privacy notice must say so.
- Consent wording needs legal review under Uganda's Data Protection and Privacy Act 2019. The marketplace rules, listing content rules and picture rules need the same review.
- Listing pictures are not scanned for content. Reporting and admin review are the only safeguard until automated scanning (for example a Cloudflare Worker) is added.
- The picture bucket is public, so a direct picture link still works after a listing is hidden or suspended. Deleting a listing removes its files.
- Moving pictures to Cloudflare R2 at launch is optional. Supabase Storage free limits are small.
- Payments happen outside the platform. Buyer safety advice for the marketplace needs to be written.
- Google OAuth app must be published before public launch.
- Vite port changes (5173 to 5176). Supabase and Google redirect settings must match the port in use.

## Launch checklist

- [ ] Separate development and production Supabase projects
- [ ] Publish the Google OAuth app
- [ ] Legal review of consent wording, privacy notice and marketplace rules
- [ ] Verify district list against UBOS
- [ ] Attempt limit on link codes (database part done in 0010; edge limit still open)
- [ ] Custom SMTP for auth emails
- [x] Search and listings exclude restricted learners in the database
- [ ] Minor status verification
- [ ] Automated scanning of listing pictures
- [x] Reports close automatically when an admin suspends a listing (0015)
- [ ] Hosting on Cloudflare Pages, with production Supabase redirect URLs
- [ ] Docs completed: SRS, DATABASE, API, SECURITY, DEPLOYMENT