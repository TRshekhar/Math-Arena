import { Navigate } from 'react-router-dom';
import AuthLayout from './AuthLayout.jsx';
import AuthForm from './AuthForm.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { usePageTitle } from '../../hooks/usePageTitle';
import { landingFor } from '../../utils/landingFor';

export default function SignupPage() {
  usePageTitle('Sign up');
  const { user } = useAuth();
  if (user) return <Navigate to={landingFor(user)} replace />;

  return (
    <AuthLayout>
      <AuthForm mode="signup" />
    </AuthLayout>
  );
}
