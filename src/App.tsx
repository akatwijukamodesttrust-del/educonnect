import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  GraduationCap, Search, Bell, MessageCircle, Home,
  Users, BookOpen, School, Briefcase, ShoppingBag,
  MapPin, Heart, MessageSquare, Share2, Plus,
  ChevronRight, Menu
} from 'lucide-react';
import './App.css';

const categories = [
  { name: 'Teachers', icon: GraduationCap, description: 'Connect with educators' },
  { name: 'Tutors', icon: BookOpen, description: 'Find learning support' },
  { name: 'Schools', icon: School, description: 'Explore institutions' },
  { name: 'Marketplace', icon: ShoppingBag, description: 'Educational supplies' },
  { name: 'Jobs', icon: Briefcase, description: 'Explore opportunities' },
];

const posts = [
  {
    name: 'Sarah Namutebi',
    role: 'Biology Teacher',
    location: 'Kampala, Uganda',
    time: '2 hours ago',
    initials: 'SN',
    content: 'Teaching Biology becomes more meaningful when learners connect classroom concepts to the world around them. Today, we explored plant adaptations using examples from our local environment.',
    tag: 'Biology Education',
    likes: 24,
    comments: 6,
  },
  {
    name: 'David Kato',
    role: 'Education Professional',
    location: 'Wakiso, Uganda',
    time: '5 hours ago',
    initials: 'DK',
    content: 'A good teacher does more than deliver content. We create opportunities for learners to investigate, question, collaborate and discover solutions to real-life challenges.',
    tag: 'Teaching & Learning',
    likes: 18,
    comments: 4,
  },
];

function App() {
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('Home');

  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="#">
          <div className="brand-icon"><GraduationCap size={27} /></div>
          <div>
            <strong>EDUCONNECT</strong>
            <span>Connecting Education</span>
          </div>
        </a>

        <div className="search-box">
          <Search size={19} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search teachers, tutors, schools, jobs..."
          />
        </div>

        <div className="header-actions">
          <button aria-label="Notifications"><Bell /></button>
          <button aria-label="Messages"><MessageCircle /></button>
          <Link className="login-button" to="/login">Log in</Link>
          <Link className="register-button" to="/register">Join EDUCONNECT</Link>
        </div>
        <button className="mobile-menu" aria-label="Open menu"><Menu /></button>
      </header>

      <main className="page-layout">
        <aside className="left-sidebar">
          <div className="sidebar-heading">DISCOVER</div>
          <button className={`side-link ${activeCategory === 'Home' ? 'active' : ''}`} onClick={() => setActiveCategory('Home')}>
            <Home /> Home
          </button>
          {categories.map(({ name, icon: Icon }) => (
            <button key={name} className={`side-link ${activeCategory === name ? 'active' : ''}`} onClick={() => setActiveCategory(name)}>
              <Icon /> {name}
            </button>
          ))}

          <div className="sidebar-divider" />
          <div className="sidebar-heading">YOUR NETWORK</div>
          <button className="side-link"><Users /> Connections</button>
          <button className="side-link"><MessageCircle /> Messages</button>

          <div className="sidebar-note">
            <GraduationCap size={25} />
            <strong>Grow your future.</strong>
            <p>Connect with people and opportunities across education.</p>
          </div>
        </aside>

        <section className="feed-column">
          <div className="welcome">
            <div>
              <span className="eyebrow">YOUR EDUCATION NETWORK</span>
              <h1>Welcome to EDUCONNECT.</h1>
              <p>Discover people, share ideas and find opportunities in education.</p>
            </div>
            <div className="welcome-icon"><GraduationCap size={48} /></div>
          </div>

          <div className="quick-categories">
            {categories.map(({ name, icon: Icon, description }) => (
              <button key={name} className="category-card" onClick={() => setActiveCategory(name)}>
                <div className="category-icon"><Icon size={23} /></div>
                <strong>{name}</strong>
                <span>{description}</span>
                <ChevronRight className="category-arrow" size={17} />
              </button>
            ))}
          </div>

          <div className="section-title">
            <div>
              <h2>{activeCategory === 'Home' ? 'Community feed' : activeCategory}</h2>
              <p>Ideas and updates from the education community</p>
            </div>
            <button className="text-button">Explore <ChevronRight size={16} /></button>
          </div>

          <div className="create-post">
            <div className="avatar own-avatar">U</div>
            <button className="post-placeholder">Share something with the education community...</button>
            <button className="post-add"><Plus size={19} /></button>
          </div>

          {posts
            .filter(post => !search || `${post.name} ${post.role} ${post.content} ${post.tag}`.toLowerCase().includes(search.toLowerCase()))
            .map((post) => (
              <article className="post-card" key={post.name}>
                <div className="post-header">
                  <div className="avatar">{post.initials}</div>
                  <div className="post-author">
                    <strong>{post.name}</strong>
                    <span>{post.role} · {post.location}</span>
                    <small>{post.time}</small>
                  </div>
                  <button className="more-button">•••</button>
                </div>
                <p className="post-content">{post.content}</p>
                <span className="post-tag">{post.tag}</span>
                <div className="post-stats">{post.likes} likes <span>{post.comments} comments</span></div>
                <div className="post-actions">
                  <button><Heart size={18} /> Like</button>
                  <button><MessageSquare size={18} /> Comment</button>
                  <button><Share2 size={18} /> Share</button>
                </div>
              </article>
            ))}
        </section>

        <aside className="right-sidebar">
          <div className="panel">
            <h3>Explore EDUCONNECT</h3>
            <p>Everything education, connected in one place.</p>
            {categories.map(({ name, icon: Icon }) => (
              <button className="explore-link" key={name} onClick={() => setActiveCategory(name)}>
                <Icon size={19} /> <span>{name}</span><ChevronRight size={16} />
              </button>
            ))}
          </div>

          <div className="panel location-panel">
            <MapPin size={22} />
            <h3>Education across Uganda</h3>
            <p>Discover educators, institutions and opportunities in your district.</p>
            <button className="outline-button">Explore locations</button>
          </div>

          <div className="footer-note">
            About EDUCONNECT · Help · Privacy · Terms
            <br /><br />© 2026 EDUCONNECT
          </div>
        </aside>
      </main>
    </div>
  );
}

export default App;