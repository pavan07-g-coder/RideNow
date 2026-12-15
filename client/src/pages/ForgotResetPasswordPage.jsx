import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { KeyRound, Loader2 } from 'lucide-react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';

export default function ForgotResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get('token') || '';
  const { addToast } = useToast();

  const [email, setEmail] = useState('');
  const [token, setToken] = useState(initialToken);
  const [password, setPassword] = useState('');
  const [devToken, setDevToken] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [step, setStep] = useState(initialToken ? 'reset' : 'forgot');

  const handleForgot = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data } = await api.post('/auth/forgot-password', { email });
      addToast(data.message, 'success');
      if (data.devResetToken) {
        setDevToken(data.devResetToken);
        setToken(data.devResetToken);
      }
      setStep('reset');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data } = await api.post('/auth/reset-password', { token, password });
      addToast(data.message, 'success');
      setStep('done');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-140px)] max-w-md items-center px-4 py-12">
      <div className="glass-card w-full rounded-3xl p-7 shadow-2xl">
        <div className="flex items-center gap-3 mb-5">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-600/20 text-sky-400">
            <KeyRound className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-xl font-bold text-white">Password Recovery</h1>
            <p className="text-xs text-slate-400">Secure token-based password reset</p>
          </div>
        </div>

        {step === 'forgot' && (
          <form onSubmit={handleForgot} className="space-y-4">
            <div>
              <label htmlFor="fp-email" className="block text-xs text-slate-300 mb-1.5">Registered Email</label>
              <input id="fp-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-4 py-3 text-sm text-white" />
            </div>
            <button type="submit" disabled={submitting} className="btn-gradient flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Send Reset Link
            </button>
          </form>
        )}

        {step === 'reset' && (
          <form onSubmit={handleReset} className="space-y-4">
            {devToken && (
              <div className="rounded-xl border border-sky-400/30 bg-sky-500/10 p-3 text-xs text-sky-200">
                SMTP not configured — development reset token auto-filled.
              </div>
            )}
            <div>
              <label htmlFor="rp-token" className="block text-xs text-slate-300 mb-1.5">Reset Token</label>
              <input id="rp-token" required value={token} onChange={(e) => setToken(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-4 py-3 text-sm text-white" />
            </div>
            <div>
              <label htmlFor="rp-pass" className="block text-xs text-slate-300 mb-1.5">New Password (min 6 chars)</label>
              <input id="rp-pass" type="password" minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-4 py-3 text-sm text-white" />
            </div>
            <button type="submit" disabled={submitting} className="btn-gradient flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Update Password
            </button>
          </form>
        )}

        {step === 'done' && (
          <div className="space-y-4 text-center">
            <p className="text-sm text-emerald-300">Password updated successfully.</p>
            <Link to="/login" className="btn-gradient inline-block rounded-xl px-6 py-3 text-sm">
              Return to Sign In
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
