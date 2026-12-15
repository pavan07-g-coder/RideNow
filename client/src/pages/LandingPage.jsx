import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bike,
  Bus,
  Car,
  CheckCircle2,
  ChevronDown,
  Clock,
  CreditCard,
  MapPin,
  Navigation,
  ShieldCheck,
  Sparkles,
  Star,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const POPULAR_CITIES = ['Bengaluru', 'Chennai', 'Hyderabad', 'Mysuru'];

const FAQS = [
  {
    q: 'How does RideNow calculate local ride fares?',
    a: 'Fares are dynamically computed on our backend using base fare, exact route distance, vehicle category rates, platform fee, and active promo codes—ensuring complete transparency with zero hidden surprises.',
  },
  {
    q: 'Can two passengers accidentally book the same bus seat?',
    a: 'No. RideNow locks selected seats atomically in MongoDB with a 10-minute checkout timer and confirms reservations only after verified payment.',
  },
  {
    q: 'How are drivers and bus operators verified?',
    a: 'Every driver submits their driving licence and vehicle documents, and every bus operator submits business permits. Accounts remain pending until reviewed and approved by an administrator.',
  },
  {
    q: 'Is real-time ride tracking shared publicly?',
    a: 'Never. Live GPS location and in-app chat are strictly restricted to the authenticated rider and assigned driver during an active ride.',
  },
];

export default function LandingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [quickTab, setQuickTab] = useState('ride');
  const [pickupText, setPickupText] = useState('Indiranagar 100ft Road, Bengaluru');
  const [dropText, setDropText] = useState('MG Road Metro Station, Bengaluru');
  const [busFrom, setBusFrom] = useState('Bengaluru');
  const [busTo, setBusTo] = useState('Chennai');
  const [busDate, setBusDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [openFaq, setOpenFaq] = useState(0);

  const handleQuickRideSubmit = (e) => {
    e.preventDefault();
    if (!user) {
      navigate('/login', { state: { redirectTo: '/rider' } });
      return;
    }
    navigate('/rider', { state: { pickupText, dropText } });
  };

  const handleQuickBusSubmit = (e) => {
    e.preventDefault();
    const params = new URLSearchParams({
      from: busFrom,
      to: busTo,
      date: busDate,
      passengers: '1',
    });
    navigate(`/buses?${params.toString()}`);
  };

  return (
    <div className="relative overflow-hidden">
      {/* Animated background orbs */}
      <div className="pointer-events-none absolute -top-32 -left-32 h-96 w-96 rounded-full bg-blue-600/20 blur-3xl animate-float-slow" />
      <div className="pointer-events-none absolute top-40 -right-24 h-80 w-80 rounded-full bg-sky-400/15 blur-3xl animate-float-slow" />

      {/* 1. Hero Section + Quick Booking Interface */}
      <section className="relative mx-auto max-w-7xl px-4 pt-12 pb-20 sm:px-6 lg:pt-16">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/30 bg-sky-400/10 px-3.5 py-1.5 text-xs font-semibold text-sky-300">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              All-in-One Urban Rides &amp; Intercity Bus Reservations
            </div>

            <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl leading-[1.1]">
              Your Journey, Your Way.{' '}
              <span className="bg-gradient-to-r from-blue-400 via-sky-300 to-cyan-200 bg-clip-text text-transparent">
                Book Smarter with RideNow.
              </span>
            </h1>

            <p className="max-w-2xl text-base sm:text-lg text-slate-300 leading-relaxed">
              Hail instant bikes, autos, and cabs with live GPS tracking and automatic driver matching, or reserve verified intercity bus seats with interactive seat maps and instant e-tickets.
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link to={user ? '/rider' : '/register'} className="btn-gradient inline-flex items-center gap-2 rounded-xl px-6 py-3.5 text-sm">
                Book a Local Ride
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/buses"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#111C30] px-6 py-3.5 text-sm font-semibold text-white hover:border-sky-400/50 transition"
              >
                <Bus className="h-4 w-4 text-sky-400" aria-hidden="true" />
                Explore Bus Routes
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-4 max-w-lg border-t border-slate-800/80">
              <div>
                <div className="text-2xl font-extrabold text-white">3 Modes</div>
                <div className="text-xs text-slate-400">Bike, Auto &amp; Cab</div>
              </div>
              <div>
                <div className="text-2xl font-extrabold text-sky-400">Live GPS</div>
                <div className="text-xs text-slate-400">Socket.IO Tracking</div>
              </div>
              <div>
                <div className="text-2xl font-extrabold text-white">Zero Double</div>
                <div className="text-xs text-slate-400">Atomic Seat Locks</div>
              </div>
            </div>
          </div>

          {/* Quick Booking Card */}
          <div className="lg:col-span-5">
            <div className="glass-card rounded-3xl p-6 shadow-2xl shadow-blue-950/50">
              <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#0B1220] p-1.5 mb-5 border border-slate-800">
                <button
                  type="button"
                  onClick={() => setQuickTab('ride')}
                  className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition ${
                    quickTab === 'ride' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Car className="h-4 w-4" aria-hidden="true" />
                  Local Ride
                </button>
                <button
                  type="button"
                  onClick={() => setQuickTab('bus')}
                  className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition ${
                    quickTab === 'bus' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Bus className="h-4 w-4" aria-hidden="true" />
                  Bus Ticket
                </button>
              </div>

              {quickTab === 'ride' ? (
                <form onSubmit={handleQuickRideSubmit} className="space-y-4">
                  <div>
                    <label htmlFor="quick-pickup" className="block text-xs font-medium text-slate-300 mb-1.5">
                      Pickup Location
                    </label>
                    <div className="relative">
                      <MapPin className="absolute left-3.5 top-3.5 h-4 w-4 text-emerald-400" aria-hidden="true" />
                      <input
                        id="quick-pickup"
                        type="text"
                        required
                        value={pickupText}
                        onChange={(e) => setPickupText(e.target.value)}
                        className="w-full rounded-xl border border-slate-700 bg-[#0B1220] pl-10 pr-4 py-3 text-sm text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="quick-drop" className="block text-xs font-medium text-slate-300 mb-1.5">
                      Destination
                    </label>
                    <div className="relative">
                      <Navigation className="absolute left-3.5 top-3.5 h-4 w-4 text-rose-400" aria-hidden="true" />
                      <input
                        id="quick-drop"
                        type="text"
                        required
                        value={dropText}
                        onChange={(e) => setDropText(e.target.value)}
                        className="w-full rounded-xl border border-slate-700 bg-[#0B1220] pl-10 pr-4 py-3 text-sm text-white"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <div className="rounded-xl border border-slate-700/70 bg-slate-900/70 p-2.5 text-center">
                      <Bike className="mx-auto h-5 w-5 text-sky-400" aria-hidden="true" />
                      <div className="mt-1 text-xs font-semibold text-white">Bike</div>
                      <div className="text-[11px] text-slate-400">From ₹25</div>
                    </div>
                    <div className="rounded-xl border border-slate-700/70 bg-slate-900/70 p-2.5 text-center">
                      <Zap className="mx-auto h-5 w-5 text-amber-400" aria-hidden="true" />
                      <div className="mt-1 text-xs font-semibold text-white">Auto</div>
                      <div className="text-[11px] text-slate-400">From ₹40</div>
                    </div>
                    <div className="rounded-xl border border-slate-700/70 bg-slate-900/70 p-2.5 text-center">
                      <Car className="mx-auto h-5 w-5 text-blue-400" aria-hidden="true" />
                      <div className="mt-1 text-xs font-semibold text-white">Cab</div>
                      <div className="text-[11px] text-slate-400">From ₹70</div>
                    </div>
                  </div>
                  <button type="submit" className="btn-gradient w-full rounded-xl py-3.5 text-sm">
                    See Fares &amp; Book Ride
                  </button>
                </form>
              ) : (
                <search>
                  <form onSubmit={handleQuickBusSubmit} className="space-y-4">
                    <div>
                      <label htmlFor="quick-from" className="block text-xs font-medium text-slate-300 mb-1.5">
                        From City
                      </label>
                      <input
                        id="quick-from"
                        list="popular-cities"
                        required
                        value={busFrom}
                        onChange={(e) => setBusFrom(e.target.value)}
                        className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-4 py-3 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="quick-to" className="block text-xs font-medium text-slate-300 mb-1.5">
                        To City
                      </label>
                      <input
                        id="quick-to"
                        list="popular-cities"
                        required
                        value={busTo}
                        onChange={(e) => setBusTo(e.target.value)}
                        className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-4 py-3 text-sm text-white"
                      />
                    </div>
                    <datalist id="popular-cities">
                      {POPULAR_CITIES.map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                    <div>
                      <label htmlFor="quick-date" className="block text-xs font-medium text-slate-300 mb-1.5">
                        Journey Date
                      </label>
                      <input
                        id="quick-date"
                        type="date"
                        required
                        value={busDate}
                        onChange={(e) => setBusDate(e.target.value)}
                        className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-4 py-3 text-sm text-white"
                      />
                    </div>
                    <button type="submit" className="btn-gradient w-full rounded-xl py-3.5 text-sm">
                      Search Available Buses
                    </button>
                  </form>
                </search>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Popular Transportation Services */}
      <section className="border-y border-slate-800/70 bg-[#111C30]/60 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-3xl font-bold text-white">Popular Transportation Services</h2>
            <p className="mt-2 text-sm text-slate-300">
              Choose the exact vehicle for your daily commute or weekend highway escape.
            </p>
          </div>
          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Bike,
                title: 'RideNow Moto',
                desc: 'Beat city gridlock with agile two-wheelers at ₹8/km.',
                badge: 'Fastest ETA',
              },
              {
                icon: Zap,
                title: 'RideNow Auto',
                desc: 'Doorstep metered auto-rickshaws with upfront digital fares.',
                badge: 'Everyday Value',
              },
              {
                icon: Car,
                title: 'RideNow Cab',
                desc: 'Air-conditioned sedans & hatchbacks with verified chauffeurs.',
                badge: 'Comfort',
              },
              {
                icon: Bus,
                title: 'Intercity Buses',
                desc: 'AC Sleepers, Volvo coaches & live interactive seat reservations.',
                badge: 'Scheduled Trips',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-slate-800 bg-[#0B1220] p-6 hover:border-sky-400/40 transition"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600/20 text-sky-400">
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </span>
                    <span className="rounded-full bg-sky-400/10 px-2.5 py-1 text-[11px] font-semibold text-sky-300">
                      {item.badge}
                    </span>
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-white">{item.title}</h3>
                  <p className="mt-2 text-sm text-slate-400 leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. How It Works & Why Choose RideNow */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl font-bold text-white">How RideNow Works</h2>
            <p className="mt-2 text-sm text-slate-300">From pickup pin to digital invoice in four seamless steps.</p>
            <ol className="mt-6 space-y-4">
              {[
                { step: '01', title: 'Select Route & Mode', text: 'Pick local pickup & drop on our live map or search intercity bus schedules.' },
                { step: '02', title: 'Transparent Fare Breakdown', text: 'Inspect exact backend-verified pricing, promo discounts, or interactive bus seats.' },
                { step: '03', title: 'Instant Matching / Atomic Lock', text: 'Nearest approved driver is matched via Socket.IO, or bus seats lock exclusively for you.' },
                { step: '04', title: 'Live Track & Digital Ticket', text: 'Follow your ride in real time, chat securely, pay via UPI/Card, and download invoices.' },
              ].map((s) => (
                <li key={s.step} className="flex gap-4 rounded-2xl border border-slate-800 bg-[#111C30]/60 p-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600/25 text-sm font-extrabold text-sky-300">
                    {s.step}
                  </span>
                  <div>
                    <h3 className="font-semibold text-white">{s.title}</h3>
                    <p className="mt-1 text-sm text-slate-400">{s.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="space-y-6">
            <h2 className="text-3xl font-bold text-white">Why Choose RideNow</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { icon: ShieldCheck, title: 'Admin-Approved Partners', desc: 'Drivers & bus operators undergo document verification before going live.' },
                { icon: CreditCard, title: 'Verified Checkout', desc: 'HMAC-verified transactions with zero sensitive card storage.' },
                { icon: Clock, title: 'Auto Re-Matching', desc: 'If a driver declines or times out, we automatically try the next nearest driver.' },
                { icon: CheckCircle2, title: 'Unified History', desc: 'All local rides, bus tickets, invoices, and notifications in one dashboard.' },
              ].map((f) => {
                const Icon = f.icon;
                return (
                  <div key={f.title} className="rounded-2xl border border-slate-800 bg-[#111C30]/60 p-5">
                    <Icon className="h-6 w-6 text-sky-400" aria-hidden="true" />
                    <h3 className="mt-3 font-semibold text-white">{f.title}</h3>
                    <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">{f.desc}</p>
                  </div>
                );
              })}
            </div>

            {/* Safety & Security Spotlight */}
            <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-5">
              <div className="flex items-center gap-2 text-emerald-300 font-semibold text-sm">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                Safety &amp; Security First
              </div>
              <p className="mt-1.5 text-xs text-slate-200 leading-relaxed">
                4-digit OTP ride start verification, role-protected Socket.IO rooms, incident reporting desk, and audit-logged admin oversight protect every journey.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Sample Testimonials */}
      <section className="border-y border-slate-800/70 bg-[#111C30]/50 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="text-3xl font-bold text-white">Traveler &amp; Partner Stories</h2>
              <p className="mt-1 text-xs text-slate-400">Sample community feedback showcasing platform workflows</p>
            </div>
          </div>
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {[
              {
                name: 'Ananya S. (Sample Rider)',
                role: 'Daily Commuter · Bengaluru',
                quote: 'Booking an auto to the metro and reserving my weekend Volvo bus seat inside the exact same app saves me so much time.',
              },
              {
                name: 'Vikram N. (Sample Driver)',
                role: 'Cab Partner · 4.9★',
                quote: 'Going online takes one tap, fare breakdowns are crystal clear, and my earnings update immediately after each trip.',
              },
              {
                name: 'GreenLine Travels (Sample Operator)',
                role: 'Intercity Bus Partner',
                quote: 'Our dispatch team manages buses, stops, schedules, and live passenger manifests from one clean dashboard.',
              },
            ].map((t) => (
              <div key={t.name} className="rounded-2xl border border-slate-800 bg-[#0B1220] p-6">
                <div className="flex gap-1 text-amber-400">
                  {[...Array(5)].map((_, idx) => (
                    <Star key={idx} className="h-4 w-4 fill-current" aria-hidden="true" />
                  ))}
                </div>
                <p className="mt-3 text-sm text-slate-300 leading-relaxed">&ldquo;{t.quote}&rdquo;</p>
                <div className="mt-4 border-t border-slate-800 pt-3">
                  <div className="text-sm font-semibold text-white">{t.name}</div>
                  <div className="text-xs text-slate-400">{t.role}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. FAQ Section */}
      <section className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
        <h2 className="text-3xl font-bold text-white text-center">Frequently Asked Questions</h2>
        <div className="mt-8 space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="rounded-2xl border border-slate-800 bg-[#111C30]/70 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-semibold text-white hover:bg-white/5"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 text-sky-400 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
                {isOpen && <div className="px-5 pb-4 text-sm text-slate-300 leading-relaxed">{item.a}</div>}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
