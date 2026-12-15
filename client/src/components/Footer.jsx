import { Link } from 'react-router-dom';
import { Car, ShieldCheck, PhoneCall, Mail } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="border-t border-slate-800/80 bg-[#070C17] text-slate-400">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div>
            <div className="flex items-center gap-2 text-white">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-sky-400">
                <Car className="h-5 w-5 text-white" aria-hidden="true" />
              </span>
              <span className="text-lg font-extrabold">
                Ride<span className="text-sky-400">Now</span>
              </span>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-400">
              Unified urban mobility and intercity bus reservation platform engineered for safe, transparent, and real-time travel.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">Platform</h3>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link to="/rider" className="hover:text-sky-300 transition">Book Local Ride</Link></li>
              <li><Link to="/buses" className="hover:text-sky-300 transition">Reserve Bus Tickets</Link></li>
              <li><Link to="/driver/register" className="hover:text-sky-300 transition">Become a Driver</Link></li>
              <li><Link to="/operator/register" className="hover:text-sky-300 transition">Partner Bus Operator</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">Portals</h3>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link to="/login" className="hover:text-sky-300 transition">Rider &amp; Driver Login</Link></li>
              <li><Link to="/login" className="hover:text-sky-300 transition">Operator Console</Link></li>
              <li><Link to="/admin/login" className="hover:text-sky-300 transition">Admin Command Center</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">Trust &amp; Support</h3>
            <ul className="mt-3 space-y-2.5 text-sm">
              <li className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
                Verified Drivers &amp; Operators
              </li>
              <li className="flex items-center gap-2">
                <PhoneCall className="h-4 w-4 text-sky-400 shrink-0" aria-hidden="true" />
                24x7 Safety Desk: +91 800-555-0199
              </li>
              <li className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-sky-400 shrink-0" aria-hidden="true" />
                support@ridenow.local
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-slate-800/80 pt-6 text-xs text-slate-500">
          <p>&copy; {new Date().getFullYear()} RideNow Mobility Technologies. All rights reserved.</p>
          <p>Built with MERN + Socket.IO + Configurable Maps &amp; Payments</p>
        </div>
      </div>
    </footer>
  );
}
