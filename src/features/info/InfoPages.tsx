import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PublicLayout } from '../../components/PublicLayout';
import './info.css';

const CONTACT_EMAIL = 'bioandchemexplained96@gmail.com';
const UPDATED = '13 November 2026';

type Section = { id: string; label: string };

function InfoPage({
  title,
  subtitle,
  sections,
  children,
}: {
  title: string;
  subtitle?: string;
  sections?: Section[];
  children: ReactNode;
}) {
  const hasToc = sections && sections.length > 0;
  return (
    <PublicLayout>
      <section className="info-hero">
        <div className="info-hero-inner">
          <nav className="info-breadcrumb">
            <Link to="/">Home</Link>
            <span>/</span>
            <span>{title}</span>
          </nav>
          <h1>{title}</h1>
          {subtitle && <p className="info-hero-sub">{subtitle}</p>}
          <p className="info-hero-updated">Last updated: {UPDATED}</p>
        </div>
      </section>
      <section className="info-body">
        <div className={`info-body-inner${hasToc ? '' : ' solo'}`}>
          {hasToc && (
            <aside className="info-toc">
              <h3>On this page</h3>
              <ul>
                {sections!.map((s) => (
                  <li key={s.id}>
                    <a href={`#${s.id}`}>{s.label}</a>
                  </li>
                ))}
              </ul>
            </aside>
          )}
          <article className="info-content">{children}</article>
        </div>
      </section>
    </PublicLayout>
  );
}

const privacySections: Section[] = [
  { id: 'who', label: '1. Who we are' },
  { id: 'what', label: '2. What we collect' },
  { id: 'how', label: '3. How we use it' },
  { id: 'who-sees', label: '4. Who can see what' },
  { id: 'services', label: '5. Services we use' },
  { id: 'children', label: '6. Children' },
  { id: 'rights', label: '7. Your rights' },
  { id: 'safe', label: '8. Keeping it safe' },
  { id: 'changes', label: '9. Changes' },
];

const termsSections: Section[] = [
  { id: 'using', label: '1. Using EDUCONNECT' },
  { id: 'account', label: '2. Your account' },
  { id: 'young', label: '3. Young people' },
  { id: 'conduct', label: '4. Rules of conduct' },
  { id: 'marketplace', label: '5. The marketplace' },
  { id: 'content', label: '6. Your content' },
  { id: 'moderation', label: '7. Moderation' },
  { id: 'guarantees', label: '8. No guarantees' },
  { id: 'law', label: '9. Changes and law' },
  { id: 'contact', label: '10. Contact' },
];

export function AboutPage() {
  return (
    <InfoPage
      title="About EDUCONNECT"
      subtitle="An education network, marketplace and opportunities platform for Uganda."
    >
      <p>
        EDUCONNECT brings together learners, parents, teachers, tutors, schools and education suppliers in
        one place.
      </p>

      <h2 id="what-you-can-do">What you can do here</h2>
      <ul>
        <li>Create a profile and find other people and organisations in education.</li>
        <li>Browse and post listings in the marketplace: stationery, laboratory supplies, school uniforms, transport, study trips and more.</li>
        <li>Message other members, like and comment on listings.</li>
      </ul>

      <h2 id="young-people">Our commitment to young people</h2>
      <p>
        Many of our members are under 18. Learners under 18 are protected by rules built into the system:
        they can only message their confirmed guardian and other confirmed learners, they cannot sell in the
        marketplace, and their phone numbers are never stored. A learner becomes visible to others only after
        a guardian link has been confirmed by an administrator.
      </p>

      <h2 id="safety">Safety and moderation</h2>
      <p>
        Members can block other members and report messages, listings and comments. Administrators review
        reports and can hide, suspend or remove content.
      </p>

      <div className="info-contact-card">
        <h2 id="contact">Contact</h2>
        <p>
          Questions, feedback or concerns:{' '}
          <a href={'mailto:' + CONTACT_EMAIL}>{CONTACT_EMAIL}</a>
        </p>
      </div>
    </InfoPage>
  );
}

export function PrivacyPage() {
  return (
    <InfoPage
      title="Privacy Policy"
      subtitle="How EDUCONNECT collects, uses and protects your information."
      sections={privacySections}
    >
      <div className="info-note">
        This is an early version written in plain language. It will be reviewed against Uganda&apos;s Data
        Protection and Privacy Act, 2019 and updated before EDUCONNECT is opened to the general public.
      </div>

      <h2 id="who">1. Who we are</h2>
      <p>
        EDUCONNECT is an education networking and marketplace platform for Uganda. You can contact us about
        privacy at <a href={'mailto:' + CONTACT_EMAIL}>{CONTACT_EMAIL}</a>.
      </p>

      <h2 id="what">2. What information we collect</h2>
      <ul>
        <li>Account details: email address, and sign-in details if you use Google sign-in.</li>
        <li>Profile details: name, username, short bio, your role or roles, and your region and district.</li>
        <li>For adults only, a phone or WhatsApp number if you choose to provide one. We never store phone or WhatsApp numbers for learners under 18.</li>
        <li>Whether you are under 18 (self-declared at sign-up), and guardian link records for learners.</li>
        <li>Content you create: messages, marketplace listings and their pictures, likes, comments and reports.</li>
        <li>Records of administrator decisions, such as confirming a guardian link or suspending a listing.</li>
      </ul>

      <h2 id="how">3. How we use it</h2>
      <ul>
        <li>To run your account and show your profile and listings to other members.</li>
        <li>To deliver messages and let members find each other.</li>
        <li>To keep young people safe, including guardian confirmation and moderation.</li>
        <li>To review reports and enforce our Terms.</li>
        <li>To send essential account emails such as password reset and confirmation links.</li>
      </ul>

      <h2 id="who-sees">4. Who can see what</h2>
      <ul>
        <li>Public profiles, listings, listing pictures and comments are visible to anyone who visits the site.</li>
        <li>Messages are visible to the people in the conversation. If a message is reported, administrators can read the reported message so they can review it.</li>
        <li>Learners under 18 who have not yet been confirmed by a guardian link are hidden from search and public profiles.</li>
        <li>Pictures you upload to listings have location and camera data removed before they are stored.</li>
      </ul>

      <h2 id="services">5. Services we use</h2>
      <p>
        We use Supabase to store accounts and data, Cloudflare to host the website, and Google if you choose
        Google sign-in. These providers process data on our behalf to run the service. We do not sell your
        personal information.
      </p>

      <h2 id="children">6. Children</h2>
      <p>
        Learners under 18 can use EDUCONNECT only with the protections described above. A guardian confirms
        the link to a learner, and administrators record each decision. If you believe a child&apos;s
        information is being handled incorrectly, contact us right away.
      </p>

      <h2 id="rights">7. Your choices and rights</h2>
      <p>
        You can edit your profile in your settings. You can ask us to give you a copy of your information,
        correct it or delete your account by emailing us. We will respond as soon as we reasonably can. You
        may also have rights under Uganda&apos;s Data Protection and Privacy Act, 2019.
      </p>

      <h2 id="safe">8. Keeping information safe</h2>
      <p>
        Access to data is restricted by database rules, and administrator actions are logged. No online
        service is completely secure, so please use a strong password and keep it private.
      </p>

      <h2 id="changes">9. Changes</h2>
      <p>We may update this policy. The date at the top shows when it last changed.</p>
    </InfoPage>
  );
}

export function TermsPage() {
  return (
    <InfoPage
      title="Terms of Use"
      subtitle="The rules for using EDUCONNECT, especially for young people and the marketplace."
      sections={termsSections}
    >
      <div className="info-note">
        This is an early version written in plain language. It will be reviewed by a legal professional and
        updated before EDUCONNECT is opened to the general public.
      </div>

      <h2 id="using">1. Using EDUCONNECT</h2>
      <p>
        By creating an account or using EDUCONNECT you agree to these Terms and to our{' '}
        <Link to="/privacy">Privacy Policy</Link>. If you do not agree, please do not use the platform.
      </p>

      <h2 id="account">2. Your account</h2>
      <ul>
        <li>Give true information, including whether you are under 18.</li>
        <li>Keep your password private. You are responsible for activity on your account.</li>
        <li>One person per account. Do not pretend to be someone else.</li>
      </ul>

      <h2 id="young">3. Young people</h2>
      <ul>
        <li>Learners under 18 may use EDUCONNECT only as learners, with the protections the platform applies.</li>
        <li>A learner must be linked to a guardian, and an administrator must confirm the link before the learner can message others or appear in search.</li>
        <li>Learners under 18 cannot sell in the marketplace or post public comments.</li>
        <li>Do not ask a learner for personal contact details, and do not try to move a conversation with a learner off the platform.</li>
      </ul>

      <h2 id="conduct">4. Rules of conduct</h2>
      <p>You agree not to:</p>
      <ul>
        <li>harass, threaten, abuse or discriminate against anyone;</li>
        <li>post anything unlawful, indecent, misleading or that infringes someone else&apos;s rights;</li>
        <li>post pictures of people without their permission;</li>
        <li>send spam or try to scam other members;</li>
        <li>try to break, misuse or gain unauthorised access to the platform.</li>
      </ul>

      <h2 id="marketplace">5. The marketplace</h2>
      <ul>
        <li>Only adults with a supplier role can post listings. Listings must be accurate and describe items or services you are able to provide.</li>
        <li>Listings must be about education-related goods and services, and must be lawful.</li>
        <li>Payments and delivery happen between buyer and seller, outside EDUCONNECT. We do not handle money and are not a party to any sale.</li>
        <li>Be careful: meet in safe public places, check goods before paying, and do not send money to people you do not know. Report anything suspicious.</li>
        <li>A verified tick means an administrator has checked a listing at a point in time. It is not a guarantee of quality or of the seller.</li>
      </ul>

      <h2 id="content">6. Your content</h2>
      <p>
        You keep ownership of what you post. By posting, you allow EDUCONNECT to display it to other members
        and visitors as part of the service. You are responsible for what you post.
      </p>

      <h2 id="moderation">7. Moderation</h2>
      <p>
        Members can report messages, listings and comments. Administrators may hide, suspend or remove
        content, and may suspend or close accounts that break these Terms.
      </p>

      <h2 id="guarantees">8. No guarantees</h2>
      <p>
        EDUCONNECT is provided as it is. We work to keep it available and safe, but we cannot promise that it
        will always work or be free of errors, and we are not responsible for dealings between members.
      </p>

      <h2 id="law">9. Changes and law</h2>
      <p>
        We may update these Terms. Continued use after a change means you accept the new version. These Terms
        are governed by the laws of Uganda.
      </p>

      <h2 id="contact">10. Contact</h2>
      <p>
        <a href={'mailto:' + CONTACT_EMAIL}>{CONTACT_EMAIL}</a>
      </p>
    </InfoPage>
  );
}