import { Navigate, useLocation } from 'react-router-dom';
import AuthLayout from './AuthLayout.jsx';
import AuthForm from './AuthForm.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { usePageTitle } from '../../hooks/usePageTitle';
import { landingFor } from '../../utils/landingFor';

export default function LoginPage() {
  usePageTitle('Log in');
  const { user } = useAuth();
  const location = useLocation();
  // Signed-in visitors skip this page and return to where they were headed, else their landing page
  // (the admin dashboard for a super admin, Home for everyone else).
  if (user) return <Navigate to={location.state?.from || landingFor(user)} replace />;

  return (
    <AuthLayout>
      <AuthForm mode="login" />
    </AuthLayout>
  );
}
