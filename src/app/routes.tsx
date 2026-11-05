import { Link, Route, Routes } from 'react-router-dom';
import App from '../App';
import { ProtectedRoute } from '../features/auth/ProtectedRoute';
import { DashboardPage, LoginPage, RegisterPage } from '../features/auth/AuthPages';
import { ForgotPasswordPage, ResetPasswordPage } from '../features/auth/PasswordResetPages';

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
        path="/dashboard"
        element={
          <ProtectedRoute>
            <DashboardPage />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}