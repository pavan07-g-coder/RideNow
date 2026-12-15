import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bus, Loader2 } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function OperatorRegisterPage() {
  const { setSession } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    operatorName: '',
    contactPerson: '',
    email: '',
    phone: '',
    password: '',
    address: '',
    businessIdNumber: '',
  });
  const [docFile, setDocFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (docFile) fd.append('registrationDoc', docFile);

      const { data } = await api.post('/operators/register', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setSession(data.token, data.user);
      addToast('Bus operator application submitted! Pending admin approval.', 'success');
      navigate('/operator', { replace: true });
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <div className="glass-card rounded-3xl p-7 shadow-2xl">
        <div className="flex items-center gap-3 border-b border-slate-800 pb-4">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-600/20 text-sky-400">
            <Bus className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-2xl font-bold text-white">Bus Operator Registration</h1>
            <p className="text-xs text-slate-400">
              Partner with RideNow to publish intercity bus routes and manage seat reservations.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="op-name" className="block text-xs text-slate-300 mb-1">Operator / Travels Name *</label>
              <input id="op-name" required value={form.operatorName} onChange={(e) => setForm({ ...form, operatorName: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
            </div>
            <div>
              <label htmlFor="op-contact" className="block text-xs text-slate-300 mb-1">Contact Person *</label>
              <input id="op-contact" required value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
            </div>
            <div>
              <label htmlFor="op-email" className="block text-xs text-slate-300 mb-1">Business Email *</label>
              <input id="op-email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
            </div>
            <div>
              <label htmlFor="op-phone" className="block text-xs text-slate-300 mb-1">Phone Number *</label>
              <input id="op-phone" type="tel" inputMode="numeric" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
            </div>
            <div>
              <label htmlFor="op-biz" className="block text-xs text-slate-300 mb-1">GSTIN / Business Permit ID *</label>
              <input id="op-biz" required value={form.businessIdNumber} onChange={(e) => setForm({ ...form, businessIdNumber: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white uppercase" />
            </div>
            <div>
              <label htmlFor="op-pass" className="block text-xs text-slate-300 mb-1">Account Password *</label>
              <input id="op-pass" type="password" required minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
            </div>
          </div>

          <div>
            <label htmlFor="op-address" className="block text-xs text-slate-300 mb-1">Headquarters Address *</label>
            <textarea id="op-address" rows={2} required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
          </div>

          <div>
            <label htmlFor="op-doc" className="block text-xs text-slate-300 mb-1">Permit / Registration Certificate (PDF/Image)</label>
            <input id="op-doc" type="file" accept="image/*,.pdf" onChange={(e) => setDocFile(e.target.files?.[0] || null)} className="w-full text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-600/20 file:px-3 file:py-2 file:text-sky-300" />
          </div>

          <button type="submit" disabled={submitting} className="btn-gradient flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm">
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Submit Operator Application
          </button>
        </form>
      </div>
    </div>
  );
}
