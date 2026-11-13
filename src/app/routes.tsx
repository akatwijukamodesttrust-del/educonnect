import { Link, Route, Routes } from 'react-router-dom';
import App from '../App';
import { ProtectedRoute } from '../features/auth/ProtectedRoute';
import { DashboardPage, LoginPage, RegisterPage } from '../features/auth/AuthPages';
import { ForgotPasswordPage, ResetPasswordPage } from '../features/auth/PasswordResetPages';
import { OnboardingGate } from '../features/onboarding/OnboardingGate';
import { OnboardingPage } from '../features/onboarding/OnboardingPage';
import { ProfilePage } from '../features/profile/ProfilePage';
import { PublicProfilePage } from '../features/profile/PublicProfilePage';
import { LearnerLinkPage } from '../features/guardian/LearnerLinkPage';
import { ParentLinkPage } from '../features/guardian/ParentLinkPage';
import { VerificationPage } from '../features/admin/VerificationPage';
import { ReportsPage } from '../features/admin/ReportsPage';
import { MessagesPage } from '../features/messaging/MessagesPage';
import { ConversationPage } from '../features/messaging/ConversationPage';
import { SearchPage } from '../features/search/SearchPage';
import { MarketplacePage } from '../features/marketplace/MarketplacePage';
import { MarketplaceDetailPage } from '../features/marketplace/MarketplaceDetailPage';
import { MarketplaceNewPage } from '../features/marketplace/MarketplaceNewPage';
import { MyListingsPage } from '../features/marketplace/MyListingsPage';
import { EditListingPage } from '../features/marketplace/EditListingPage';
import { AdminListingsPage } from '../features/marketplace/AdminListingsPage';
import { AdminListingReportsPage } from '../features/marketplace/AdminListingReportsPage';
import { AboutPage, PrivacyPage, TermsPage } from '../features/info/InfoPages';
import { HelpCentrePage } from '../features/help/HelpCentrePage';

function NotFoundPage() {
  return (
    <main className="auth-page">
      <div className="auth-card">
        <h1>Page not found</h1>
        <p><Link to="/">Back to homepage</Link></p>
      </div>
    </main>
  );
}

function Completed({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute>
      <OnboardingGate require="completed">{children}</OnboardingGate>
    </ProtectedRoute>
  );
}

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<App />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/u/:username" element={<PublicProfilePage />} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="/terms" element={<TermsPage />} />
      <Route path="/help" element={<HelpCentrePage />} />
      <Route
        path="/onboarding"
        element={
          <ProtectedRoute>
            <OnboardingGate require="incomplete">
              <OnboardingPage />
            </OnboardingGate>
          </ProtectedRoute>
        }
      />
      <Route path="/dashboard" element={<Completed><DashboardPage /></Completed>} />
      <Route path="/search" element={<Completed><SearchPage /></Completed>} />
      <Route path="/marketplace" element={<MarketplacePage />} />
      <Route path="/marketplace/:id" element={<MarketplaceDetailPage />} />
      <Route path="/marketplace/new" element={<Completed><MarketplaceNewPage /></Completed>} />
      <Route path="/marketplace/mine" element={<Completed><MyListingsPage /></Completed>} />
      <Route path="/marketplace/:id/edit" element={<Completed><EditListingPage /></Completed>} />
      <Route path="/admin/listings" element={<Completed><AdminListingsPage /></Completed>} />
      <Route path="/admin/listing-reports" element={<Completed><AdminListingReportsPage /></Completed>} />
      <Route path="/settings/profile" element={<Completed><ProfilePage /></Completed>} />
      <Route path="/settings/guardian" element={<Completed><LearnerLinkPage /></Completed>} />
      <Route path="/settings/link-child" element={<Completed><ParentLinkPage /></Completed>} />
      <Route path="/messages" element={<Completed><MessagesPage /></Completed>} />
      <Route path="/messages/:id" element={<Completed><ConversationPage /></Completed>} />
      <Route path="/admin/verification" element={<Completed><VerificationPage /></Completed>} />
      <Route path="/admin/reports" element={<Completed><ReportsPage /></Completed>} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}