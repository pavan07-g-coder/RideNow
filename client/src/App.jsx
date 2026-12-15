import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ProtectedRoute from './components/ProtectedRoute';

const LandingPage = lazy(() => import('./pages/LandingPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const DriverRegisterPage = lazy(() => import('./pages/DriverRegisterPage'));
const OperatorRegisterPage = lazy(() => import('./pages/OperatorRegisterPage'));
const ForgotResetPasswordPage = lazy(() => import('./pages/ForgotResetPasswordPage'));
const BusBookingPage = lazy(() => import('./pages/BusBookingPage'));

const RiderDashboard = lazy(() => import('./dashboards/rider/RiderDashboard'));
const DriverDashboard = lazy(() => import('./dashboards/driver/DriverDashboard'));
const OperatorDashboard = lazy(() => import('./dashboards/operator/OperatorDashboard'));
const AdminDashboard = lazy(() => import('./dashboards/admin/AdminDashboard'));

function PageFallback() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="h-9 w-9 animate-spin rounded-full border-4 border-sky-400/20 border-t-sky-400" />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <div className="flex min-h-screen flex-col bg-[#0B1220] text-slate-100">
            <Navbar />
            <main className="flex-1">
              <Suspense fallback={<PageFallback />}>
                <Routes>
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/admin/login" element={<LoginPage adminOnly />} />
                  <Route path="/register" element={<RegisterPage />} />
                  <Route path="/driver/register" element={<DriverRegisterPage />} />
                  <Route path="/operator/register" element={<OperatorRegisterPage />} />
                  <Route path="/forgot-password" element={<ForgotResetPasswordPage />} />
                  <Route path="/reset-password" element={<ForgotResetPasswordPage />} />
                  <Route path="/buses" element={<BusBookingPage />} />

                  <Route
                    path="/rider"
                    element={
                      <ProtectedRoute roles={['rider']}>
                        <RiderDashboard />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/driver"
                    element={
                      <ProtectedRoute roles={['driver']}>
                        <DriverDashboard />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/operator"
                    element={
                      <ProtectedRoute roles={['operator']}>
                        <OperatorDashboard />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin"
                    element={
                      <ProtectedRoute roles={['admin']}>
                        <AdminDashboard />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </main>
            <Footer />
          </div>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
