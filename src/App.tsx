import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import {
  GraduationCap, Search, Bell, MessageCircle, Home,
  Users, BookOpen, School, Briefcase, ShoppingBag,
  ChevronRight, Menu, X, User, LayoutDashboard, Info, LifeBuoy, Shield, FileText, LogIn
} from 'lucide-react';
import { useAuth } from './features/auth/AuthContext';

import logo from './assets/logo.svg';
import './App.css';
import './features/feed/feed.css';
import { HomeFeed } from './features/feed/HomeFeed';
import { PostsFeed } from './features/feed/PostsFeed';

type Category = { name: string; icon: LucideIcon; description: string; to?: string };

const categories: Category[] = [
  { name: 'Teachers', icon: GraduationCap, description: 'Connect with educators' },
  { name: 'Tutors', icon: BookOpen, description: 'Find learning support' },
  { name: 'Schools', icon: School, description: 'Explore institutions' },
  { name: 'Marketplace', icon: ShoppingBag, description: 'Educational supplies', to: '/marketplace' },
  { name: 'Jobs', icon: Briefcase, description: 'Explore opportunities' },
];

function App() {
  const navigate = useNavigate();
  const { session } = useAuth();
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('Home');
  const [menuOpen, setMenuOpen] = useState(false);

  function choose(category: Category) {
    if (category.to) {
      navigate(category.to);
      return;
    }
    setActiveCategory(category.name);
  }

  function handleSearchSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
  }

  return (
    <div className="app">
      <header className="topbar">
        <Link className="brand" to="/">
          <img className="brand-logo" src={logo} alt="EDUCONNECT logo" />
          <div>
            <strong>EDUCONNECT</strong>
            <span>Connecting Education</span>
          </div>
        </Link>

        <form className="search-box" onSubmit={handleSearchSubmit}>
          <Search size={19} />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setActiveCategory('Home');
            }}
            placeholder="Search listings, suppliers, services..."
            aria-label="Search listings"
          />
        </form>

        <div className="header-actions">
          <button aria-label="Notifications" title="Notifications are coming soon" disabled>
            <Bell />
          </button>
          <button aria-label="Messages" onClick={() => navigate('/messages')}>
            <MessageCircle />
          </button>
          {session ? (
            <Link className="register-button" to="/dashboard">Dashboard</Link>
          ) : (
            <>
              <Link className="login-button" to="/login">Log in</Link>
              <Link className="register-button" to="/register">Join EDUCONNECT</Link>
            </>
          )}
        </div>
        <button className="mobile-menu" aria-label="Open menu" onClick={() => setMenuOpen(true)}><Menu /></button>
      </header>

      <main className="page-layout">
        {menuOpen && <div className="menu-backdrop" onClick={() => setMenuOpen(false)} />}
        <aside
          className={`left-sidebar${menuOpen ? ' open' : ''}`}
          onClick={(e) => { if ((e.target as HTMLElement).closest('button, a')) setMenuOpen(false); }}
        >
          <button type="button" className="menu-close" aria-label="Close menu" onClick={() => setMenuOpen(false)}><X size={20} /></button>
          <div className="sidebar-heading">DISCOVER</div>
          <button className={`side-link ${activeCategory === 'Home' ? 'active' : ''}`} onClick={() => setActiveCategory('Home')}>
            <Home /> Home
          </button>
          {categories.map((category) => {
            const Icon = category.icon;
            return (
              <button
                key={category.name}
                className={`side-link ${activeCategory === category.name ? 'active' : ''}`}
                onClick={() => choose(category)}
              >
                <Icon /> {category.name}
              </button>
            );
          })}

          <div className="sidebar-divider" />
          <div className="sidebar-heading">YOUR NETWORK</div>
          <button className={`side-link ${activeCategory === 'Connections' ? 'active' : ''}`} onClick={() => setActiveCategory('Connections')}>
            <Users /> Connections
          </button>
          <button className="side-link" onClick={() => navigate('/messages')}>
            <MessageCircle /> Messages
          </button>

          <div className="sidebar-divider" />
          <div className="sidebar-heading">ACCOUNT</div>
          {session ? (
            <>
              <Link className="side-link" to="/dashboard"><LayoutDashboard /> Dashboard</Link>
              <Link className="side-link" to="/settings/profile"><User /> Profile and settings</Link>
            </>
          ) : (
            <>
              <Link className="side-link" to="/login"><LogIn /> Log in</Link>
              <Link className="side-link" to="/register"><User /> Join EDUCONNECT</Link>
            </>
          )}

          <div className="sidebar-divider" />
          <div className="sidebar-heading">MORE</div>
          <Link className="side-link" to="/about"><Info /> About</Link>
          <Link className="side-link" to="/help"><LifeBuoy /> Help</Link>
          <Link className="side-link" to="/privacy"><Shield /> Privacy Policy</Link>
          <Link className="side-link" to="/terms"><FileText /> Terms</Link>

          <div className="sidebar-note">
            <GraduationCap size={25} />
            <strong>Grow your future.</strong>
            <p>Connect with people and opportunities across education.</p>
          </div>

          <div className="footer-note">
            <Link to="/about">About</Link> &middot; <Link to="/help">Help</Link> &middot; <Link to="/privacy">Privacy</Link> &middot; <Link to="/terms">Terms</Link>
            <br /><br />&copy; 2026 EDUCONNECT
          </div>
        </aside>

        <section className="feed-column">
          <div className="welcome">
            <div>
              <span className="eyebrow">YOUR EDUCATION NETWORK</span>
              <h1>Welcome to EDUCONNECT.</h1>
              <p>Discover people, share ideas and find opportunities in education.</p>
              <div className="welcome-actions">
                {!session && <Link to="/register">Join EDUCONNECT</Link>}
                <Link className={session ? '' : 'welcome-secondary'} to="/marketplace">
                  Browse the marketplace
                </Link>
              </div>
            </div>
            <div className="welcome-icon"><GraduationCap size={48} /></div>
          </div>

          <div className="quick-categories">
            {categories.map((category) => {
              const Icon = category.icon;
              return (
                <button key={category.name} className="category-card" onClick={() => choose(category)}>
                  <div className="category-icon"><Icon size={23} /></div>
                  <strong>{category.name}</strong>
                  <span>{category.description}</span>
                  <ChevronRight className="category-arrow" size={17} />
                </button>
              );
            })}
          </div>

          {activeCategory === 'Home' ? (
            <>
              <div className="section-title">
                <div>
                  <h2>Recent posts</h2>
                  <p>What the EDUCONNECT community is sharing</p>
                </div>
              </div>
              <PostsFeed />

              <div className="section-title">
                <div>
                  <h2>Latest on the marketplace</h2>
                  <p>The newest listings from sellers across Uganda</p>
                </div>
                <Link className="text-button" to="/marketplace">
                  Explore <ChevronRight size={16} />
                </Link>
              </div>
              <HomeFeed search={search} />
            </>
          ) : (
            <>
              <div className="section-title">
                <div>
                  <h2>{activeCategory}</h2>
                  <p>This part of EDUCONNECT is on its way</p>
                </div>
              </div>
              <p className="feed-message">
                {activeCategory} is coming soon. For now you can browse the{' '}
                <Link to="/marketplace">marketplace</Link> or go back to the{' '}
                <button type="button" className="text-button" onClick={() => setActiveCategory('Home')}>
                  home feed
                </button>.
              </p>
            </>
          )}
        </section>
      </main>
    </div>
  );
}

export default App;