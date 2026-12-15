import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Bell, Bus, Car, LogOut, Menu, Shield, User, X, CheckCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, logout, notifications, unreadCount, markNotificationsRead } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const navigate = useNavigate();

  const dashboardPath =
    user?.role === 'admin'
      ? '/admin'
      : user?.role === 'driver'
      ? '/driver'
      : user?.role === 'operator'
      ? '/operator'
      : '/rider';

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    navigate('/');
  };

  const navLinkClass = ({ isActive }) =>
    `px-3 py-2 rounded-lg text-sm font-medium transition ${
      isActive
        ? 'bg-blue-600/20 text-sky-300 border border-sky-400/30'
        : 'text-slate-300 hover:text-white hover:bg-white/5'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#0B1220]/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5 group">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-sky-400 text-white shadow-lg shadow-blue-600/30 group-hover:scale-105 transition">
            <Car className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <span className="text-lg font-extrabold tracking-tight text-white">
              Ride<span className="text-sky-400">Now</span>
            </span>
            <span className="hidden sm:block text-[10px] uppercase tracking-widest text-slate-400">
              Rides &amp; Bus Mobility
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-1">
          <NavLink to="/" end className={navLinkClass}>
            Home
          </NavLink>
          <NavLink to="/buses" className={navLinkClass}>
            <span className="inline-flex items-center gap-1.5">
              <Bus className="h-4 w-4" aria-hidden="true" />
              Bus Tickets
            </span>
          </NavLink>
          {user && (
            <NavLink to={dashboardPath} className={navLinkClass}>
              Dashboard
            </NavLink>
          )}
          {!user && (
            <>
              <NavLink to="/driver/register" className={navLinkClass}>
                Drive with Us
              </NavLink>
              <NavLink to="/operator/register" className={navLinkClass}>
                Bus Operators
              </NavLink>
            </>
          )}
        </nav>

        {/* Right Actions */}
        <div className="hidden md:flex items-center gap-3">
          {user ? (
            <>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((o) => !o)}
                  aria-label={`Notifications (${unreadCount} unread)`}
                  aria-expanded={notifOpen}
                  className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700/70 bg-slate-900/80 text-slate-300 hover:text-white hover:border-sky-400/50 transition"
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-sky-500 px-1 text-[10px] font-bold text-slate-950">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-700/80 bg-[#111C30] p-3 shadow-2xl">
                    <div className="flex items-center justify-between border-b border-slate-700/60 pb-2 mb-2">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                        Notifications
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() => markNotificationsRead()}
                          className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300"
                        >
                          <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-72 overflow-y-auto space-y-2">
                      {notifications.length === 0 ? (
                        <p className="py-6 text-center text-xs text-slate-400">No notifications yet.</p>
                      ) : (
                        notifications.slice(0, 8).map((n) => (
                          <button
                            key={n._id}
                            type="button"
                            onClick={() => markNotificationsRead(n._id)}
                            className={`w-full text-left rounded-xl p-2.5 text-xs transition ${
                              n.isRead
                                ? 'bg-slate-900/40 text-slate-400'
                                : 'bg-blue-600/15 border border-sky-400/20 text-slate-100'
                            }`}
                          >
                            <div className="font-semibold text-white">{n.title}</div>
                            <div className="mt-0.5 text-slate-300 leading-snug">{n.message}</div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              <Link
                to={dashboardPath}
                className="flex items-center gap-2 rounded-xl border border-slate-700/70 bg-slate-900/80 px-3 py-2 text-sm text-slate-200 hover:border-sky-400/40"
              >
                {user.role === 'admin' ? (
                  <Shield className="h-4 w-4 text-sky-400" aria-hidden="true" />
                ) : (
                  <User className="h-4 w-4 text-sky-400" aria-hidden="true" />
                )}
                <span className="max-w-[120px] truncate font-medium">{user.fullName}</span>
                <span className="rounded-md bg-blue-600/25 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-sky-300">
                  {user.role}
                </span>
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700/70 px-3 py-2 text-sm font-medium text-slate-300 hover:bg-rose-500/15 hover:text-rose-300 hover:border-rose-500/30 transition"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Logout
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-xl px-4 py-2 text-sm font-medium text-slate-200 hover:bg-white/5 transition"
              >
                Sign In
              </Link>
              <Link to="/register" className="btn-gradient rounded-xl px-4 py-2 text-sm">
                Create Account
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen((o) => !o)}
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
          className="md:hidden rounded-xl border border-slate-700/70 p-2 text-slate-200 hover:bg-white/5"
        >
          {mobileOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-slate-800 bg-[#0B1220] px-4 py-4 space-y-2">
          <Link to="/" onClick={() => setMobileOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/5">
            Home
          </Link>
          <Link to="/buses" onClick={() => setMobileOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/5">
            Bus Tickets
          </Link>
          {user ? (
            <>
              <Link to={dashboardPath} onClick={() => setMobileOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-semibold text-sky-300 bg-blue-600/15">
                Go to {user.role.toUpperCase()} Dashboard
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full text-left rounded-xl px-3 py-2.5 text-sm font-medium text-rose-300 hover:bg-rose-500/10"
              >
                Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/driver/register" onClick={() => setMobileOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/5">
                Drive with Us
              </Link>
              <Link to="/operator/register" onClick={() => setMobileOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/5">
                Bus Operators
              </Link>
              <div className="pt-2 flex gap-2">
                <Link to="/login" onClick={() => setMobileOpen(false)} className="flex-1 text-center rounded-xl border border-slate-700 py-2.5 text-sm font-medium text-slate-200">
                  Sign In
                </Link>
                <Link to="/register" onClick={() => setMobileOpen(false)} className="flex-1 text-center btn-gradient rounded-xl py-2.5 text-sm">
                  Register
                </Link>
              </div>
            </>
          )}
        </div>
      )}
    </header>
  );
}
