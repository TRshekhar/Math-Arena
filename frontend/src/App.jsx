import { useEffect } from 'react';
import { Route, Routes } from 'react-router-dom';
import { loadSession } from './services/auth';
import { trackVisit } from './services/track';

import PublicLayout from './components/layout/PublicLayout.jsx';
import AppLayout from './components/layout/AppLayout.jsx';
import ScrollToTop from './components/layout/ScrollToTop.jsx';
import ProtectedRoute from './routes/ProtectedRoute.jsx';
import FeatureRoute from './routes/FeatureRoute.jsx';

import LandingPage from './pages/landing/LandingPage.jsx';
import LoginPage from './pages/auth/LoginPage.jsx';
import SignupPage from './pages/auth/SignupPage.jsx';
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage.jsx';
import AboutPage from './pages/info/AboutPage.jsx';
import ContactPage from './pages/info/ContactPage.jsx';
import TermsPage from './pages/legal/TermsPage.jsx';
import PrivacyPage from './pages/legal/PrivacyPage.jsx';

import HomePage from './pages/home/HomePage.jsx';
import ProfilePage from './pages/account/ProfilePage.jsx';
import SettingsPage from './pages/account/SettingsPage.jsx';
import HistoryPage from './pages/account/HistoryPage.jsx';
import HistoryDetailPage from './pages/account/HistoryDetailPage.jsx';
import InsightsPage from './pages/account/InsightsPage.jsx';
import PlansPage from './pages/subscription/PlansPage.jsx';
import StartContestPage from './pages/contest/StartContestPage.jsx';
import DashboardPage from './pages/contest/DashboardPage.jsx';
import ScanQrPage from './pages/contest/ScanQrPage.jsx';
import ArenaPage from './pages/arena/ArenaPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import AdminLayout from './pages/admin/AdminLayout.jsx';
import GrowthPage from './pages/admin/GrowthPage.jsx';
import FunnelPage from './pages/admin/FunnelPage.jsx';
import ContestantsPage from './pages/admin/ContestantsPage.jsx';
import HealthPage from './pages/admin/HealthPage.jsx';
import ErrorsPage from './pages/admin/ErrorsPage.jsx';
import LivePage from './pages/admin/LivePage.jsx';

import { ROUTES } from './config/routes';

export default function App() {
  // A visit is counted once per session, and only for people who are not signed in (the funnel starts at a stranger).
  useEffect(() => {
    if (!loadSession()) trackVisit();
  }, []);

  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route element={<PublicLayout />}>
          <Route path={ROUTES.landing} element={<LandingPage />} />
          <Route path={ROUTES.login} element={<LoginPage />} />
          <Route path={ROUTES.signup} element={<SignupPage />} />
          <Route path={ROUTES.forgot} element={<ForgotPasswordPage />} />
          <Route path={ROUTES.about} element={<AboutPage />} />
          <Route path={ROUTES.contact} element={<ContactPage />} />
          <Route path={ROUTES.terms} element={<TermsPage />} />
          <Route path={ROUTES.privacy} element={<PrivacyPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route path={ROUTES.home} element={<HomePage />} />
            <Route path={ROUTES.profile} element={<ProfilePage />} />
            <Route path={ROUTES.settings} element={<SettingsPage />} />
            <Route path={ROUTES.history} element={<HistoryPage />} />
            <Route path={ROUTES.historyPattern} element={<HistoryDetailPage />} />
            <Route path={ROUTES.insights} element={<InsightsPage />} />
            <Route path={ROUTES.admin} element={<AdminLayout />}>
              <Route index element={<GrowthPage />} />
              <Route path="funnel" element={<FunnelPage />} />
              <Route path="contestants" element={<ContestantsPage />} />
              <Route path="health" element={<HealthPage />} />
              <Route path="errors" element={<ErrorsPage />} />
              <Route path="live" element={<LivePage />} />
            </Route>
            <Route
              path={ROUTES.plans}
              element={
                <FeatureRoute flag="subscriptions">
                  <PlansPage />
                </FeatureRoute>
              }
            />
            <Route path={ROUTES.start} element={<StartContestPage />} />
            <Route path={ROUTES.dashboard} element={<DashboardPage />} />
            <Route path={ROUTES.scan} element={<ScanQrPage />} />
          </Route>
          {/* Full screen: no header or footer while a contest is played. */}
          <Route path={ROUTES.arena} element={<ArenaPage />} />
        </Route>
      </Routes>
    </>
  );
}
