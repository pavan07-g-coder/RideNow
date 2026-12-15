import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Bus,
  CheckCircle2,
  Clock,
  Download,
  Filter,
  Loader2,
  MapPin,
  ShieldCheck,
  Ticket,
  Users,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import PaymentModal from '../components/PaymentModal';

export default function BusBookingPage() {
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [cities, setCities] = useState(['Bengaluru', 'Chennai', 'Hyderabad', 'Mysuru']);
  const [from, setFrom] = useState(searchParams.get('from') || 'Bengaluru');
  const [to, setTo] = useState(searchParams.get('to') || 'Chennai');
  const [date, setDate] = useState(searchParams.get('date') || new Date().toISOString().slice(0, 10));
  const [passengers, setPassengers] = useState(Number(searchParams.get('passengers') || 1));

  // Filters
  const [busType, setBusType] = useState('');
  const [departureSlot, setDepartureSlot] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(true);

  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(false);

  // Seat selection & checkout state
  const [activeSchedule, setActiveSchedule] = useState(null);
  const [seatMap, setSeatMap] = useState(null);
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [promoCode, setPromoCode] = useState('');
  const [lockData, setLockData] = useState(null);
  const [lockSecondsLeft, setLockSecondsLeft] = useState(0);
  const [passengerForms, setPassengerForms] = useState([]);
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [locking, setLocking] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [confirmedTicket, setConfirmedTicket] = useState(null);

  useEffect(() => {
    api.get('/buses/cities').then(({ data }) => {
      if (data.cities?.length) setCities(data.cities);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (user) {
      setContactEmail(user.email || '');
      setContactPhone(user.mobile || '');
    }
  }, [user]);

  const searchBuses = async (e) => {
    if (e) e.preventDefault();
    setLoading(true);
    try {
      const params = new URLSearchParams({
        from,
        to,
        date,
        passengers: String(passengers),
        onlyAvailable: String(onlyAvailable),
      });
      if (busType) params.set('busType', busType);
      if (departureSlot) params.set('departureSlot', departureSlot);
      if (maxPrice) params.set('maxPrice', maxPrice);

      const { data } = await api.get(`/buses/search?${params.toString()}`);
      setSchedules(data.schedules || []);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    searchBuses();
  }, [busType, departureSlot, onlyAvailable]);

  // Countdown timer for temporary seat lock
  useEffect(() => {
    if (!lockData?.expiresAt) {
      setLockSecondsLeft(0);
      return;
    }
    const updateTimer = () => {
      const diff = Math.max(0, Math.floor((new Date(lockData.expiresAt).getTime() - Date.now()) / 1000));
      setLockSecondsLeft(diff);
      if (diff === 0) {
        setLockData(null);
        addToast('Seat lock expired. Please lock your seats again.', 'warning');
      }
    };
    updateTimer();
    const id = setInterval(updateTimer, 1000);
    return () => clearInterval(id);
  }, [lockData]);

  const openSeatSelector = async (schedule) => {
    try {
      const { data } = await api.get(`/buses/${schedule._id}/seats`);
      setActiveSchedule(data.schedule);
      setSeatMap(data.seatMap);
      setSelectedSeats([]);
      setLockData(null);
      setConfirmedTicket(null);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const toggleSeat = (seatId) => {
    if (!seatMap) return;
    if (seatMap.bookedSeats.includes(seatId) || seatMap.lockedSeats.includes(seatId)) return;
    if (lockData) return; // unlock or reload if already locked

    setSelectedSeats((prev) => {
      if (prev.includes(seatId)) return prev.filter((s) => s !== seatId);
      if (prev.length >= Math.max(passengers, 1)) {
        addToast(`Maximum ${Math.max(passengers, 1)} seat(s) for current passenger count.`, 'info');
        return prev;
      }
      return [...prev, seatId];
    });
  };

  const handleLockSeats = async () => {
    if (!user) {
      addToast('Please sign in as a rider to reserve seats.', 'info');
      navigate('/login', { state: { redirectTo: '/buses' } });
      return;
    }
    if (user.role !== 'rider') {
      addToast('Please use a Rider account to book bus tickets.', 'warning');
      return;
    }
    if (selectedSeats.length === 0) {
      addToast('Select at least one seat first.', 'warning');
      return;
    }

    setLocking(true);
    try {
      const { data } = await api.post('/bus-bookings/lock-seats', {
        scheduleId: activeSchedule._id,
        seats: selectedSeats,
        promoCode,
      });
      setLockData(data);
      setPassengerForms(
        data.seats.map((seat, idx) => ({
          seatNumber: seat,
          name: idx === 0 ? user.fullName || '' : '',
          age: '',
          gender: 'Female',
        }))
      );
      addToast(data.message, 'success');
    } catch (err) {
      addToast(err.message, 'error');
      openSeatSelector(activeSchedule);
    } finally {
      setLocking(false);
    }
  };

  const handleProceedPayment = (e) => {
    e.preventDefault();
    for (const p of passengerForms) {
      if (!p.name.trim() || !p.age || Number(p.age) < 1) {
        addToast(`Enter valid name and age for seat ${p.seatNumber}.`, 'error');
        return;
      }
    }
    setPaymentModalOpen(true);
  };

  const handlePaymentSuccess = async (paymentDetails, method) => {
    try {
      const { data } = await api.post('/bus-bookings/confirm', {
        scheduleId: activeSchedule._id,
        lockToken: lockData.lockToken,
        passengers: passengerForms,
        contactEmail,
        contactPhone,
        promoCode: lockData.pricing?.promoApplied || promoCode,
        paymentMethod: method,
        paymentDetails,
      });
      setConfirmedTicket(data.booking);
      setLockData(null);
      addToast(`Ticket confirmed! Ref: ${data.booking.bookingReference}`, 'success');
      searchBuses();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const downloadTicket = (booking) => {
    const lines = [
      '================ RIDENOW DIGITAL BUS TICKET ================',
      `Booking Reference : ${booking.bookingReference}`,
      `Status            : ${booking.bookingStatus.toUpperCase()}`,
      `Route             : ${booking.routeId?.originCity} -> ${booking.routeId?.destinationCity}`,
      `Journey Date      : ${booking.scheduleId?.journeyDate}`,
      `Departure / Arr   : ${booking.scheduleId?.departureTime} - ${booking.scheduleId?.arrivalTime}`,
      `Bus               : ${booking.busId?.busName} (${booking.busId?.busNumber})`,
      `Operator          : ${booking.operatorId?.operatorName} (${booking.operatorId?.phone})`,
      `Seats             : ${booking.seats?.join(', ')}`,
      'Passengers:',
      ...booking.passengers.map((p) => `  - Seat ${p.seatNumber}: ${p.name} (${p.age} yrs, ${p.gender})`),
      `Total Paid        : INR ${booking.totalAmount}`,
      '============================================================',
    ].join('\n');

    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${booking.bookingReference}-ticket.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const durationText = (mins) => {
    if (!mins) return '—';
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${m}m`;
  };

  const seatRows = useMemo(() => {
    if (!seatMap?.allSeats) return [];
    const { leftCols = 2, rightCols = 2 } = seatMap.layout || {};
    const perRow = leftCols + rightCols;
    const rows = [];
    for (let i = 0; i < seatMap.allSeats.length; i += perRow) {
      rows.push({
        left: seatMap.allSeats.slice(i, i + leftCols),
        right: seatMap.allSeats.slice(i + leftCols, i + perRow),
      });
    }
    return rows;
  }, [seatMap]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-8">
      {/* Search Header */}
      <section className="glass-card rounded-3xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
          <div>
            <h1 className="text-2xl font-extrabold text-white">Intercity Bus Reservations</h1>
            <p className="text-xs text-slate-400">
              Search verified routes, pick seats on live layouts, and get instant digital tickets.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Atomic Seat Protection
          </span>
        </div>

        <search>
          <form onSubmit={searchBuses} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label htmlFor="bus-from" className="block text-xs text-slate-300 mb-1">From City</label>
              <input id="bus-from" list="bus-cities" value={from} onChange={(e) => setFrom(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
            </div>
            <div>
              <label htmlFor="bus-to" className="block text-xs text-slate-300 mb-1">To City</label>
              <input id="bus-to" list="bus-cities" value={to} onChange={(e) => setTo(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
            </div>
            <datalist id="bus-cities">
              {cities.map((c) => <option key={c} value={c} />)}
            </datalist>
            <div>
              <label htmlFor="bus-date" className="block text-xs text-slate-300 mb-1">Journey Date</label>
              <input id="bus-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
            </div>
            <div>
              <label htmlFor="bus-pax" className="block text-xs text-slate-300 mb-1">Passengers</label>
              <input id="bus-pax" type="number" min={1} max={6} value={passengers} onChange={(e) => setPassengers(Number(e.target.value) || 1)} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
            </div>
            <div className="flex items-end">
              <button type="submit" disabled={loading} className="btn-gradient w-full rounded-xl py-2.5 text-sm flex items-center justify-center gap-2">
                {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Search Buses
              </button>
            </div>
          </form>
        </search>

        {/* Filters */}
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-800 pt-4 text-xs">
          <span className="inline-flex items-center gap-1 text-slate-400 font-semibold">
            <Filter className="h-3.5 w-3.5" aria-hidden="true" /> Filters:
          </span>
          <select aria-label="Bus Type Filter" value={busType} onChange={(e) => setBusType(e.target.value)} className="rounded-lg border border-slate-700 bg-[#0B1220] px-3 py-1.5 text-slate-200">
            <option value="">All Bus Types</option>
            <option value="Volvo Multi-Axle">Volvo Multi-Axle</option>
            <option value="AC Sleeper">AC Sleeper</option>
            <option value="AC Seater">AC Seater</option>
            <option value="Non-AC Seater">Non-AC Seater</option>
            <option value="Electric Coach">Electric Coach</option>
          </select>
          <select aria-label="Departure Time Filter" value={departureSlot} onChange={(e) => setDepartureSlot(e.target.value)} className="rounded-lg border border-slate-700 bg-[#0B1220] px-3 py-1.5 text-slate-200">
            <option value="">Any Departure Time</option>
            <option value="morning">Morning (5AM–12PM)</option>
            <option value="afternoon">Afternoon (12PM–5PM)</option>
            <option value="evening">Evening (5PM–9PM)</option>
            <option value="night">Night (9PM–5AM)</option>
          </select>
          <input
            type="number"
            placeholder="Max ₹ Price"
            aria-label="Maximum Price"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            onBlur={() => searchBuses()}
            className="w-28 rounded-lg border border-slate-700 bg-[#0B1220] px-3 py-1.5 text-slate-200"
          />
          <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
            <input type="checkbox" checked={onlyAvailable} onChange={(e) => setOnlyAvailable(e.target.checked)} className="accent-blue-500" />
            Available seats only
          </label>
          <button
            type="button"
            onClick={() => {
              setDate('');
              setBusType('');
              setDepartureSlot('');
              setMaxPrice('');
            }}
            className="text-sky-400 hover:underline ml-auto"
          >
            Show all upcoming dates
          </button>
        </div>
      </section>

      {/* Digital Ticket Confirmation Card */}
      {confirmedTicket && (
        <section className="rounded-3xl border border-emerald-500/40 bg-emerald-950/20 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-8 w-8 text-emerald-400" aria-hidden="true" />
              <div>
                <h2 className="text-xl font-bold text-white">Bus Ticket Confirmed!</h2>
                <p className="text-xs text-emerald-300">
                  Reference: <span className="font-mono font-bold">{confirmedTicket.bookingReference}</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => downloadTicket(confirmedTicket)}
              className="btn-gradient inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download Digital Ticket
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-2xl bg-[#0B1220]/80 p-4 text-sm">
            <div>
              <div className="text-xs text-slate-400">Journey</div>
              <div className="font-semibold text-white">
                {confirmedTicket.routeId?.originCity} → {confirmedTicket.routeId?.destinationCity}
              </div>
              <div className="text-xs text-slate-400">
                {confirmedTicket.scheduleId?.journeyDate} · {confirmedTicket.scheduleId?.departureTime} – {confirmedTicket.scheduleId?.arrivalTime}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Bus &amp; Operator</div>
              <div className="font-semibold text-white">{confirmedTicket.busId?.busName}</div>
              <div className="text-xs text-slate-400">{confirmedTicket.operatorId?.operatorName}</div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Seats &amp; Paid</div>
              <div className="font-semibold text-sky-300">{confirmedTicket.seats?.join(', ')}</div>
              <div className="text-xs text-emerald-400 font-semibold">₹{confirmedTicket.totalAmount} Paid</div>
            </div>
          </div>
        </section>
      )}

      {/* Results + Interactive Seat Selection Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Bus Cards */}
        <div className={`${activeSchedule ? 'lg:col-span-6' : 'lg:col-span-12'} space-y-4`}>
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-32 animate-pulse rounded-2xl bg-[#111C30]" />
              ))}
            </div>
          ) : schedules.length === 0 ? (
            <div className="glass-card rounded-2xl p-10 text-center">
              <Bus className="mx-auto h-10 w-10 text-slate-500" aria-hidden="true" />
              <h2 className="mt-3 text-lg font-bold text-white">No buses matched your filter</h2>
              <p className="mt-1 text-xs text-slate-400">
                Try clearing the date filter or searching Bengaluru → Chennai / Hyderabad / Mysuru.
              </p>
            </div>
          ) : (
            schedules.map((sch) => {
              const isSelected = activeSchedule?._id === sch._id;
              return (
                <article
                  key={sch._id}
                  className={`rounded-2xl border p-5 transition ${
                    isSelected
                      ? 'border-sky-400 bg-blue-950/30 shadow-lg shadow-blue-950/40'
                      : 'border-slate-800 bg-[#111C30]/80 hover:border-slate-600'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-bold text-white">{sch.busId?.busName}</h2>
                        <span className="rounded-md bg-blue-600/25 px-2 py-0.5 text-[11px] font-semibold text-sky-300">
                          {sch.busId?.busType}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Operated by <span className="text-slate-200 font-medium">{sch.operatorId?.operatorName}</span> · {sch.journeyDate}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
                        <div>
                          <span className="font-bold text-white">{sch.departureTime}</span>
                          <span className="ml-1.5 text-xs text-slate-400">{sch.routeId?.originCity}</span>
                        </div>
                        <div className="flex items-center gap-1 text-xs text-sky-400">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          {durationText(sch.routeId?.estimatedDurationMin)}
                        </div>
                        <div>
                          <span className="font-bold text-white">{sch.arrivalTime}</span>
                          <span className="ml-1.5 text-xs text-slate-400">{sch.routeId?.destinationCity}</span>
                        </div>
                      </div>
                      {sch.routeId?.intermediateStops?.length > 0 && (
                        <p className="mt-2 text-[11px] text-slate-400 flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-slate-500" aria-hidden="true" />
                          Stops: {sch.routeId.intermediateStops.map((st) => st.city).join(' • ')}
                        </p>
                      )}
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                      <div className="text-right">
                        <div className="text-2xl font-extrabold text-sky-400">₹{sch.basePrice}</div>
                        <div className="text-xs text-emerald-400 flex items-center gap-1 justify-end">
                          <Users className="h-3.5 w-3.5" aria-hidden="true" />
                          {sch.availableSeatsCount} seats left
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openSeatSelector(sch)}
                        className="btn-gradient rounded-xl px-4 py-2 text-xs"
                      >
                        Select Seats
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Seat Layout & Checkout Drawer */}
        {activeSchedule && seatMap && (
          <div className="lg:col-span-6">
            <div className="glass-card sticky top-20 rounded-3xl p-6 space-y-5">
              <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-white flex items-center gap-2">
                    <Ticket className="h-5 w-5 text-sky-400" aria-hidden="true" />
                    Select Seats — {activeSchedule.busId?.busName}
                  </h2>
                  <p className="text-xs text-slate-400">
                    {activeSchedule.routeId?.originCity} → {activeSchedule.routeId?.destinationCity} · ₹{activeSchedule.basePrice}/seat
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveSchedule(null);
                    setLockData(null);
                  }}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  Close
                </button>
              </div>

              {/* Seat Legend */}
              <div className="flex flex-wrap gap-4 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-4 w-4 rounded border border-slate-600 bg-slate-900" /> Available
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-4 w-4 rounded bg-blue-600 border border-sky-300" /> Selected
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-4 w-4 rounded bg-slate-700 opacity-50" /> Booked
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-4 w-4 rounded bg-amber-500/40 border border-amber-400" /> Locked
                </span>
              </div>

              {/* Interactive Bus Deck */}
              <div className="rounded-2xl border border-slate-800 bg-[#0B1220] p-4 max-w-sm mx-auto">
                <div className="text-right text-[10px] uppercase tracking-widest text-slate-500 border-b border-slate-800 pb-2 mb-3">
                  Driver Cabin →
                </div>
                <div className="space-y-2">
                  {seatRows.map((row, rIdx) => (
                    <div key={rIdx} className="flex items-center justify-between gap-4">
                      <div className="flex gap-2">
                        {row.left.map((seatId) => {
                          const isBooked = seatMap.bookedSeats.includes(seatId);
                          const isLocked = seatMap.lockedSeats.includes(seatId);
                          const isChosen = selectedSeats.includes(seatId);
                          return (
                            <button
                              key={seatId}
                              type="button"
                              disabled={isBooked || isLocked || Boolean(lockData)}
                              onClick={() => toggleSeat(seatId)}
                              aria-label={`Seat ${seatId}`}
                              aria-pressed={isChosen}
                              className={`h-10 w-11 rounded-lg text-xs font-bold transition ${
                                isBooked
                                  ? 'bg-slate-800 text-slate-600 cursor-not-allowed'
                                  : isLocked
                                  ? 'bg-amber-500/30 border border-amber-400/60 text-amber-200 cursor-not-allowed'
                                  : isChosen
                                  ? 'bg-blue-600 border border-sky-300 text-white shadow'
                                  : 'border border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-400'
                              }`}
                            >
                              {seatId}
                            </button>
                          );
                        })}
                      </div>
                      <div className="w-6" />
                      <div className="flex gap-2">
                        {row.right.map((seatId) => {
                          const isBooked = seatMap.bookedSeats.includes(seatId);
                          const isLocked = seatMap.lockedSeats.includes(seatId);
                          const isChosen = selectedSeats.includes(seatId);
                          return (
                            <button
                              key={seatId}
                              type="button"
                              disabled={isBooked || isLocked || Boolean(lockData)}
                              onClick={() => toggleSeat(seatId)}
                              aria-label={`Seat ${seatId}`}
                              aria-pressed={isChosen}
                              className={`h-10 w-11 rounded-lg text-xs font-bold transition ${
                                isBooked
                                  ? 'bg-slate-800 text-slate-600 cursor-not-allowed'
                                  : isLocked
                                  ? 'bg-amber-500/30 border border-amber-400/60 text-amber-200 cursor-not-allowed'
                                  : isChosen
                                  ? 'bg-blue-600 border border-sky-300 text-white shadow'
                                  : 'border border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-400'
                              }`}
                            >
                              {seatId}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {!lockData ? (
                <div className="space-y-3 border-t border-slate-800 pt-4">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                      placeholder="Promo code (e.g. BUSFIRST150)"
                      aria-label="Bus promo code"
                      className="flex-1 rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2 text-xs text-white uppercase"
                    />
                    <button
                      type="button"
                      disabled={locking || selectedSeats.length === 0}
                      onClick={handleLockSeats}
                      className="btn-gradient rounded-xl px-4 py-2 text-xs flex items-center gap-1.5"
                    >
                      {locking && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                      Lock {selectedSeats.length || ''} Seat(s)
                    </button>
                  </div>
                  {selectedSeats.length > 0 && (
                    <p className="text-xs text-slate-300">
                      Selected: <span className="font-bold text-sky-300">{selectedSeats.join(', ')}</span> · Est. Subtotal: ₹
                      {selectedSeats.length * activeSchedule.basePrice} + ₹{selectedSeats.length * 20} fee
                    </p>
                  )}
                </div>
              ) : (
                <form onSubmit={handleProceedPayment} className="space-y-4 border-t border-slate-800 pt-4">
                  <div className="flex items-center justify-between rounded-xl bg-amber-500/15 border border-amber-500/30 px-3.5 py-2 text-xs text-amber-200">
                    <span>Seats locked: {lockData.seats.join(', ')}</span>
                    <span className="font-mono font-bold">
                      {Math.floor(lockSecondsLeft / 60)}:{String(lockSecondsLeft % 60).padStart(2, '0')} left
                    </span>
                  </div>

                  <div className="space-y-3 max-h-56 overflow-y-auto pr-1">
                    {passengerForms.map((pax, idx) => (
                      <div key={pax.seatNumber} className="rounded-xl border border-slate-800 bg-[#0B1220] p-3 space-y-2">
                        <div className="text-xs font-semibold text-sky-300">Passenger for Seat {pax.seatNumber}</div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            required
                            placeholder="Full Name"
                            value={pax.name}
                            onChange={(e) => {
                              const next = [...passengerForms];
                              next[idx].name = e.target.value;
                              setPassengerForms(next);
                            }}
                            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                          />
                          <input
                            type="number"
                            required
                            min={1}
                            max={120}
                            placeholder="Age"
                            value={pax.age}
                            onChange={(e) => {
                              const next = [...passengerForms];
                              next[idx].age = e.target.value;
                              setPassengerForms(next);
                            }}
                            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                          />
                          <select
                            value={pax.gender}
                            onChange={(e) => {
                              const next = [...passengerForms];
                              next[idx].gender = e.target.value;
                              setPassengerForms(next);
                            }}
                            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                          >
                            <option value="Female">Female</option>
                            <option value="Male">Male</option>
                            <option value="Other">Other</option>
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="email"
                      required
                      placeholder="Ticket Email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      className="rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-xs text-white"
                    />
                    <input
                      type="tel"
                      required
                      placeholder="Contact Mobile"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      className="rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-xs text-white"
                    />
                  </div>

                  <div className="rounded-xl bg-[#0B1220] p-3 text-xs space-y-1 border border-slate-800">
                    <div className="flex justify-between text-slate-400">
                      <span>Tickets ({lockData.pricing.seatCount} × ₹{lockData.pricing.pricePerSeat})</span>
                      <span>₹{lockData.pricing.ticketSubtotal}</span>
                    </div>
                    <div className="flex justify-between text-slate-400">
                      <span>Convenience Fee</span>
                      <span>₹{lockData.pricing.convenienceFee}</span>
                    </div>
                    {lockData.pricing.discountAmount > 0 && (
                      <div className="flex justify-between text-emerald-400">
                        <span>Promo ({lockData.pricing.promoApplied})</span>
                        <span>-₹{lockData.pricing.discountAmount}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-sm font-bold text-white border-t border-slate-800 pt-1.5">
                      <span>Total Payable</span>
                      <span className="text-sky-400">₹{lockData.pricing.totalAmount}</span>
                    </div>
                  </div>

                  <button type="submit" className="btn-gradient w-full rounded-xl py-3 text-sm">
                    Proceed to Pay ₹{lockData.pricing.totalAmount}
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>

      {lockData && (
        <PaymentModal
          open={paymentModalOpen}
          onClose={() => setPaymentModalOpen(false)}
          bookingType="bus"
          scheduleId={activeSchedule?._id}
          seats={lockData.seats}
          promoCode={lockData.pricing?.promoApplied || promoCode}
          amount={lockData.pricing?.totalAmount || 0}
          title="Confirm Bus Ticket Payment"
          onSuccess={handlePaymentSuccess}
        />
      )}
    </div>
  );
}
