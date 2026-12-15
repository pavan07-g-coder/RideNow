import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2, Lock, Shield, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const DEMO_ACCOUNTS = [
  { label: 'Rider', email: 'rider@ridenow.com', role: 'rider' },
  { label: 'Cab Driver', email: 'driver.cab@ridenow.com', role: 'driver' },
  { label: 'Bus Operator', email: 'operator@ridenow.com', role: 'operator' },
  { label: 'Admin', email: 'admin@ridenow.com', role: 'admin' },
];

export default function LoginPage({ adminOnly = false }) {
  const { login } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const user = await login(identifier, password);
      if (adminOnly && user.role !== 'admin') {
        setErrorMsg('Administrator credentials are required for this portal.');
        setSubmitting(false);
        return;
      }
      addToast(`Welcome back, ${user.fullName}!`, 'success');
      const target =
        location.state?.redirectTo ||
        (user.role === 'admin'
          ? '/admin'
          : user.role === 'driver'
          ? '/driver'
          : user.role === 'operator'
          ? '/operator'
          : '/rider');
      navigate(target, { replace: true });
    } catch (err) {
      setErrorMsg(err.message);
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (email) => {
    setIdentifier(email);
    setPassword('RideNow@123');
    setErrorMsg('');
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-140px)] max-w-md items-center px-4 py-12">
      <div className="glass-card w-full rounded-3xl p-7 shadow-2xl">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-600/20 text-sky-400">
            {adminOnly ? <Shield className="h-6 w-6" aria-hidden="true" /> : <Lock className="h-6 w-6" aria-hidden="true" />}
          </span>
          <div>
            <h1 className="text-2xl font-bold text-white">
              {adminOnly ? 'Administrator Sign In' : 'Sign in to RideNow'}
            </h1>
            <p className="text-xs text-slate-400">
              {adminOnly
                ? 'Protected command-center access'
                : 'Access your Rider, Driver, Operator, or Admin dashboard'}
            </p>
          </div>
        </div>

        {errorMsg && (
          <div role="alert" className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-identifier" className="block text-xs font-medium text-slate-300 mb-1.5">
              Email or Mobile Number
            </label>
            <input
              id="login-identifier"
              name="identifier"
              type="text"
              required
              autoComplete="username"
              autocorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="you@example.com or 9800000002"
              className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-4 py-3 text-sm text-white"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="login-password" className="block text-xs font-medium text-slate-300">
                Password
              </label>
              <Link to="/forgot-password" className="text-xs text-sky-400 hover:text-sky-300">
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#0B1220] pl-4 pr-11 py-3 text-sm text-white"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-pressed={showPassword}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-2.5 rounded-lg p-1.5 text-slate-400 hover:text-white"
              >
                {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn-gradient flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Sign In
          </button>
        </form>

        {/* Quick Demo Accounts Helper */}
        <div className="mt-6 rounded-2xl border border-slate-800 bg-[#0B1220]/90 p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
            <UserCheck className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            Demo Accounts (Password: RideNow@123)
          </div>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.filter((a) => !adminOnly || a.role === 'admin').map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => fillDemo(acc.email)}
                className="rounded-lg border border-slate-700/70 bg-slate-900/70 px-2.5 py-1.5 text-left text-xs text-slate-200 hover:border-sky-400/50 transition"
              >
                <div className="font-semibold text-sky-300">{acc.label}</div>
                <div className="truncate text-[10px] text-slate-400">{acc.email}</div>
              </button>
            ))}
          </div>
        </div>

        {!adminOnly && (
          <p className="mt-5 text-center text-xs text-slate-400">
            New to RideNow?{' '}
            <Link to="/register" className="font-semibold text-sky-400 hover:text-sky-300">
              Create Rider Account
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
