import { Link, Route, Routes } from 'react-router-dom';
import App from '../App';
import { ProtectedRoute } from '../features/auth/ProtectedRoute';
import { DashboardPage, LoginPage, RegisterPage } from '../features/auth/AuthPages';
import { ForgotPasswordPage, ResetPasswordPage } from '../features/auth/PasswordResetPages';
import { OnboardingGate } from '../features/onboarding/OnboardingGate';
import { OnboardingPage } from '../features/onboarding/OnboardingPage';
import { ProfilePage } from '../features/profile/ProfilePage';
import { LearnerLinkPage } from '../features/guardian/LearnerLinkPage';
import { ParentLinkPage } from '../features/guardian/ParentLinkPage';
import { VerificationPage } from '../features/admin/VerificationPage';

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

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<App />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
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
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <OnboardingGate require="completed">
              <DashboardPage />
            </OnboardingGate>
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings/profile"
        element={
          <ProtectedRoute>
            <OnboardingGate require="completed">
              <ProfilePage />
            </OnboardingGate>
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings/guardian"
        element={
          <ProtectedRoute>
            <OnboardingGate require="completed">
              <LearnerLinkPage />
            </OnboardingGate>
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings/link-child"
        element={
          <ProtectedRoute>
            <OnboardingGate require="completed">
              <ParentLinkPage />
            </OnboardingGate>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/verification"
        element={
          <ProtectedRoute>
            <OnboardingGate require="completed">
              <VerificationPage />
            </OnboardingGate>
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}