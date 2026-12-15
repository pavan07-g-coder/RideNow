import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Car, FileText, Loader2 } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function DriverRegisterPage() {
  const { setSession } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    mobile: '',
    password: '',
    address: '',
    licenceNumber: '',
    licenceExpiryDate: '2030-01-01',
    vehicleType: 'cab',
    registrationNumber: '',
    vehicleModel: '',
    vehicleCapacity: '4',
    vehicleColor: 'White',
  });
  const [files, setFiles] = useState({ profilePhoto: null, licenceDocument: null, vehiclePhoto: null });
  const [submitting, setSubmitting] = useState(false);

  const handleVehicleTypeChange = (type) => {
    const cap = type === 'bike' ? '1' : type === 'auto' ? '3' : '4';
    setForm((prev) => ({ ...prev, vehicleType: type, vehicleCapacity: cap }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (files.profilePhoto) fd.append('profilePhoto', files.profilePhoto);
      if (files.licenceDocument) fd.append('licenceDocument', files.licenceDocument);
      if (files.vehiclePhoto) fd.append('vehiclePhoto', files.vehiclePhoto);

      const { data } = await api.post('/drivers/register', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setSession(data.token, data.user);
      addToast('Driver application submitted! Awaiting admin approval.', 'success');
      navigate('/driver', { replace: true });
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="glass-card rounded-3xl p-7 shadow-2xl">
        <div className="flex items-center gap-3 border-b border-slate-800 pb-4">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-600/20 text-sky-400">
            <Car className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-2xl font-bold text-white">Partner Driver Registration</h1>
            <p className="text-xs text-slate-400">
              Submit your licence &amp; vehicle details. Accounts become active after admin verification.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-6">
          <fieldset className="space-y-4">
            <legend className="text-xs font-semibold uppercase tracking-wider text-sky-400">Personal Details</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="drv-name" className="block text-xs text-slate-300 mb-1">Full Name *</label>
                <input id="drv-name" required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
              </div>
              <div>
                <label htmlFor="drv-email" className="block text-xs text-slate-300 mb-1">Email *</label>
                <input id="drv-email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
              </div>
              <div>
                <label htmlFor="drv-mobile" className="block text-xs text-slate-300 mb-1">Mobile Number *</label>
                <input id="drv-mobile" type="tel" inputMode="numeric" required value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
              </div>
              <div>
                <label htmlFor="drv-pass" className="block text-xs text-slate-300 mb-1">Password *</label>
                <input id="drv-pass" type="password" required minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="drv-address" className="block text-xs text-slate-300 mb-1">Residential Address *</label>
                <textarea id="drv-address" rows={2} required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
              </div>
              <div>
                <label htmlFor="drv-photo" className="block text-xs text-slate-300 mb-1">Profile Photograph (JPG/PNG)</label>
                <input id="drv-photo" type="file" accept="image/*" onChange={(e) => setFiles({ ...files, profilePhoto: e.target.files?.[0] || null })} className="w-full text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-600/20 file:px-3 file:py-2 file:text-sky-300" />
              </div>
            </div>
          </fieldset>

          <fieldset className="space-y-4">
            <legend className="text-xs font-semibold uppercase tracking-wider text-sky-400">Driving Licence Information</legend>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="drv-lic" className="block text-xs text-slate-300 mb-1">Licence Number *</label>
                <input id="drv-lic" required value={form.licenceNumber} onChange={(e) => setForm({ ...form, licenceNumber: e.target.value })} placeholder="KA03-2022-001122" className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white uppercase" />
              </div>
              <div>
                <label htmlFor="drv-exp" className="block text-xs text-slate-300 mb-1">Expiry Date *</label>
                <input id="drv-exp" type="date" required value={form.licenceExpiryDate} onChange={(e) => setForm({ ...form, licenceExpiryDate: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
              </div>
              <div>
                <label htmlFor="drv-doc" className="block text-xs text-slate-300 mb-1">Licence Document (PDF/Img)</label>
                <input id="drv-doc" type="file" accept="image/*,.pdf" onChange={(e) => setFiles({ ...files, licenceDocument: e.target.files?.[0] || null })} className="w-full text-xs text-slate-300 file:mr-2 file:rounded-lg file:border-0 file:bg-blue-600/20 file:px-3 file:py-2 file:text-sky-300" />
              </div>
            </div>
          </fieldset>

          <fieldset className="space-y-4">
            <legend className="text-xs font-semibold uppercase tracking-wider text-sky-400">Vehicle Details</legend>
            <div className="grid grid-cols-3 gap-3">
              {['bike', 'auto', 'cab'].map((vt) => (
                <button
                  key={vt}
                  type="button"
                  onClick={() => handleVehicleTypeChange(vt)}
                  className={`rounded-xl border py-2.5 text-sm font-semibold uppercase transition ${
                    form.vehicleType === vt
                      ? 'border-sky-400 bg-blue-600/25 text-white'
                      : 'border-slate-700 bg-[#0B1220] text-slate-400'
                  }`}
                >
                  {vt}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="veh-reg" className="block text-xs text-slate-300 mb-1">Registration Number *</label>
                <input id="veh-reg" required value={form.registrationNumber} onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })} placeholder="KA01AB1234" className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white uppercase" />
              </div>
              <div>
                <label htmlFor="veh-model" className="block text-xs text-slate-300 mb-1">Vehicle Model *</label>
                <input id="veh-model" required value={form.vehicleModel} onChange={(e) => setForm({ ...form, vehicleModel: e.target.value })} placeholder="Maruti Dzire / Bajaj RE" className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
              </div>
              <div>
                <label htmlFor="veh-cap" className="block text-xs text-slate-300 mb-1">Passenger Capacity *</label>
                <input id="veh-cap" type="number" min={1} max={8} required value={form.vehicleCapacity} onChange={(e) => setForm({ ...form, vehicleCapacity: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
              </div>
              <div>
                <label htmlFor="veh-photo" className="block text-xs text-slate-300 mb-1">Vehicle Photo</label>
                <input id="veh-photo" type="file" accept="image/*" onChange={(e) => setFiles({ ...files, vehiclePhoto: e.target.files?.[0] || null })} className="w-full text-xs text-slate-300 file:mr-2 file:rounded-lg file:border-0 file:bg-blue-600/20 file:px-3 file:py-2 file:text-sky-300" />
              </div>
            </div>
          </fieldset>

          <button type="submit" disabled={submitting} className="btn-gradient flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm">
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <FileText className="h-4 w-4" aria-hidden="true" />
            Submit Driver Application
          </button>
        </form>
      </div>
    </div>
  );
}
