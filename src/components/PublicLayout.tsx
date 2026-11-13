import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext';
import logo from '../assets/logo.svg';
import './public-layout.css';

const NAV = [
  { to: '/', label: 'Home' },
  { to: '/marketplace', label: 'Marketplace' },
  { to: '/about', label: 'About' },
  { to: '/privacy', label: 'Privacy' },
  { to: '/terms', label: 'Terms' },
  { to: '/help', label: 'Help' },
];

export function PublicLayout({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const location = useLocation();

  return (
    <div className="public-shell">
      <header className="public-header">
        <div className="public-header-inner">
          <Link className="public-brand" to="/">
            <img src={logo} alt="EDUCONNECT logo" />
            <div>
              <strong>EDUCONNECT</strong>
              <span>Connecting Education</span>
            </div>
          </Link>
          <nav className="public-nav">
            {NAV.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={location.pathname === item.to ? 'active' : ''}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="public-actions">
            {session ? (
              <Link className="public-cta" to="/dashboard">Dashboard</Link>
            ) : (
              <>
                <Link className="public-login" to="/login">Log in</Link>
                <Link className="public-cta" to="/register">Join EDUCONNECT</Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="public-main">{children}</main>

      <footer className="public-footer">
        <div className="public-footer-inner">
          <div>
            <div className="public-footer-brand">EDUCONNECT</div>
            <p>An education network, marketplace and opportunities platform for Uganda.</p>
          </div>
          <div>
            <h4>Explore</h4>
            <Link to="/marketplace">Marketplace</Link>
            <Link to="/search">Search</Link>
          </div>
          <div>
            <h4>Company</h4>
            <Link to="/about">About</Link>
            <Link to="/help">Help Centre</Link>
          </div>
          <div>
            <h4>Legal</h4>
            <Link to="/privacy">Privacy Policy</Link>
            <Link to="/terms">Terms of Use</Link>
          </div>
        </div>
        <div className="public-footer-bottom">
          &copy; 2026 EDUCONNECT &middot; Made for Uganda
        </div>
      </footer>
    </div>
  );
}