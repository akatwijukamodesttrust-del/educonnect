import { Mail, MessageCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PublicLayout } from '../../components/PublicLayout';
import './help.css';

const WHATSAPP_NUMBER = '256776781591';
const WHATSAPP_DISPLAY = '+256 776 781 591';
const CONTACT_EMAIL = 'bioandchemexplained96@gmail.com';

const faqs = [
  {
    q: `How do I create an account?`,
    a: `Click "Join EDUCONNECT" at the top of any page. You can sign up with your email and a password, or with Google. If you are under 18, tick the learner box at sign-up.`,
  },
  {
    q: `Can learners under 18 use EDUCONNECT?`,
    a: `Yes, with protections. A learner must be linked to a guardian, and an administrator must confirm the link before the learner becomes visible to others. Learners under 18 can only message their confirmed guardian and other confirmed learners, cannot sell in the marketplace, and their phone numbers are never stored.`,
  },
  {
    q: `What is a guardian link?`,
    a: `A parent or guardian links their own EDUCONNECT account to the learner's. An administrator then reviews and confirms the link. Until it is confirmed, the learner is hidden from search and public profiles.`,
  },
  {
    q: `How does the marketplace work?`,
    a: `Browse listings, message the seller, and agree the details between you. Payments and delivery happen outside EDUCONNECT — we do not handle money. Meet in safe public places, check goods before paying, and never send money to someone you do not know.`,
  },
  {
    q: `How do I report a message, listing or comment?`,
    a: `Use the report button on the message, listing or comment. Administrators review every report and can hide, suspend or remove content. If a message is reported, administrators can read the reported message to review it.`,
  },
  {
    q: `I have forgotten my password.`,
    a: `On the login page, click "Forgot password" and follow the email link. If the email does not arrive, check your spam folder, or contact us using the buttons above.`,
  },
  {
    q: `How do I download my data or delete my account?`,
    a: `Email us at ${CONTACT_EMAIL} from the address on your account. We will respond as soon as we reasonably can.`,
  },
];

export function HelpCentrePage() {
  const whatsappHref = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    'Hello EDUCONNECT, I need help with...'
  )}`;

  return (
    <PublicLayout>
      <section className="help-hero">
        <div className="help-hero-inner">
          <nav className="help-breadcrumb">
            <Link to="/">Home</Link>
            <span>/</span>
            <span>Help Centre</span>
          </nav>
          <h1>How can we help?</h1>
          <p className="help-hero-sub">
            Get answers to common questions, or talk to us directly on WhatsApp or by email.
          </p>
        </div>
      </section>

      <section className="help-body">
        <div className="help-body-inner">
          <div className="help-contact-grid">
            <a
              className="help-contact-card"
              href={whatsappHref}
              target="_blank"
              rel="noreferrer"
            >
              <div className="help-contact-icon whatsapp">
                <MessageCircle size={26} />
              </div>
              <div className="help-contact-body">
                <strong>Chat on WhatsApp</strong>
                <span>{WHATSAPP_DISPLAY}</span>
              </div>
            </a>

            <a className="help-contact-card" href={`mailto:${CONTACT_EMAIL}`}>
              <div className="help-contact-icon email">
                <Mail size={26} />
              </div>
              <div className="help-contact-body">
                <strong>Email us</strong>
                <span>{CONTACT_EMAIL}</span>
              </div>
            </a>
          </div>

          <div className="help-card">
            <h2>Frequently asked questions</h2>
            <p className="help-card-sub">Tap a question to see the answer.</p>
            <div className="help-faq">
              {faqs.map((item, i) => (
                <details className="help-faq-item" key={i}>
                  <summary>{item.q}</summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </div>

          <div className="help-card">
            <h2>Still need help?</h2>
            <p>
              We usually reply within one working day. For urgent safety concerns about a learner, please
              message us on WhatsApp.
            </p>
            <div className="help-quick-links">
              <Link to="/about">About EDUCONNECT</Link>
              <Link to="/privacy">Privacy Policy</Link>
              <Link to="/terms">Terms of Use</Link>
              <Link to="/marketplace">Browse the marketplace</Link>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}