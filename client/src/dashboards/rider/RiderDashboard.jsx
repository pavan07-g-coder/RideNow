import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Bike,
  Bus,
  Car,
  CreditCard,
  Download,
  HelpCircle,
  History,
  Loader2,
  MapPin,
  MessageSquare,
  Navigation,
  Phone,
  RefreshCw,
  Send,
  Settings,
  ShieldAlert,
  Star,
  User,
  Zap,
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import RideMap from '../../components/RideMap';
import PaymentModal from '../../components/PaymentModal';
import ConfirmDialog from '../../components/ConfirmDialog';

const PRESET_LOCATIONS = [
  { label: 'Indiranagar 100ft Road, Bengaluru', lat: 12.9784, lng: 77.6412 },
  { label: 'MG Road Metro Station, Bengaluru', lat: 12.9756, lng: 77.6066 },
  { label: 'Koramangala 4th Block, Bengaluru', lat: 12.9352, lng: 77.6245 },
  { label: 'Manyata Tech Park, Bengaluru', lat: 13.0458, lng: 77.6203 },
  { label: 'Majestic Bus Terminal, Bengaluru', lat: 12.9767, lng: 77.5713 },
  { label: 'Whitefield ITPL, Bengaluru', lat: 12.9855, lng: 77.7366 },
];

const STATUS_BADGE = {
  searching: 'bg-amber-500/20 text-amber-300',
  driver_assigned: 'bg-sky-500/20 text-sky-300',
  driver_accepted: 'bg-blue-500/20 text-blue-300',
  driver_arriving: 'bg-indigo-500/20 text-indigo-300',
  ride_started: 'bg-emerald-500/20 text-emerald-300',
  ride_completed: 'bg-emerald-600/25 text-emerald-300',
  cancelled: 'bg-rose-500/20 text-rose-300',
};

export default function RiderDashboard() {
  const { user, socket, refreshMe } = useAuth();
  const { addToast } = useToast();
  const location = useLocation();

  const [tab, setTab] = useState('book'); // book | history | profile | support
  const [pickup, setPickup] = useState({
    address: location.state?.pickupText || PRESET_LOCATIONS[0].label,
    lat: PRESET_LOCATIONS[0].lat,
    lng: PRESET_LOCATIONS[0].lng,
  });
  const [destination, setDestination] = useState({
    address: location.state?.dropText || PRESET_LOCATIONS[1].label,
    lat: PRESET_LOCATIONS[1].lat,
    lng: PRESET_LOCATIONS[1].lng,
  });
  const [mapPickMode, setMapPickMode] = useState('destination');

  const [estimates, setEstimates] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('cab');
  const [promoCode, setPromoCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('upi');
  const [estimating, setEstimating] = useState(false);
  const [bookingLoading, setBookingLoading] = useState(false);

  const [activeRide, setActiveRide] = useState(null);
  const [driverLocation, setDriverLocation] = useState(null);
  const [chatText, setChatText] = useState('');

  const [rideHistory, setRideHistory] = useState([]);
  const [busHistory, setBusHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [payModalRide, setPayModalRide] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null); // { type: 'ride' | 'bus', id }
  const [ratingVal, setRatingVal] = useState(5);
  const [ratingComment, setRatingComment] = useState('');

  // Profile & Support state
  const [profileForm, setProfileForm] = useState({
    fullName: user?.fullName || '',
    mobile: user?.mobile || '',
    address: user?.currentLocation?.address || 'Indiranagar, Bengaluru',
  });
  const [supportForm, setSupportForm] = useState({ category: 'safety', subject: '', description: '' });
  const [complaints, setComplaints] = useState([]);

  const fetchBookings = async () => {
    setLoadingHistory(true);
    try {
      const { data } = await api.get('/riders/bookings');
      setRideHistory(data.rides || []);
      setBusHistory(data.busBookings || []);

      const ongoing = (data.rides || []).find((r) =>
        ['searching', 'driver_assigned', 'driver_accepted', 'driver_arriving', 'ride_started'].includes(r.status)
      );
      setActiveRide(ongoing || null);
      if (ongoing?.driverId?.currentLocation?.coordinates) {
        setDriverLocation({
          lat: ongoing.driverId.currentLocation.coordinates[1],
          lng: ongoing.driverId.currentLocation.coordinates[0],
        });
      }
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoadingHistory(false);
    }
  };

  const fetchEstimates = async () => {
    setEstimating(true);
    try {
      const { data } = await api.post('/rides/estimate', { pickup, destination, promoCode });
      setEstimates(data.estimates || []);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setEstimating(false);
    }
  };

  useEffect(() => {
    fetchBookings();
    fetchEstimates();
    api.get('/riders/complaints').then(({ data }) => setComplaints(data.complaints || [])).catch(() => {});
  }, []);

  // Join active ride room for live Socket.IO tracking & chat
  useEffect(() => {
    if (!socket || !activeRide?._id) return;
    socket.emit('ride:join', activeRide._id);

    const onUpdated = (updated) => {
      if (updated._id === activeRide._id) {
        setActiveRide(updated);
        if (updated.driverId?.currentLocation?.coordinates) {
          setDriverLocation({
            lat: updated.driverId.currentLocation.coordinates[1],
            lng: updated.driverId.currentLocation.coordinates[0],
          });
        }
        if (updated.status === 'ride_completed' || updated.status === 'cancelled') {
          fetchBookings();
        }
      }
    };

    const onLocation = (loc) => {
      if (loc.rideId === activeRide._id) {
        setDriverLocation({ lat: loc.lat, lng: loc.lng });
      }
    };

    const onMessage = ({ rideId, message }) => {
      if (rideId === activeRide._id) {
        setActiveRide((prev) =>
          prev ? { ...prev, messages: [...(prev.messages || []), message] } : prev
        );
      }
    };

    const onNoDrivers = (payload) => {
      if (payload.rideId === activeRide._id) {
        addToast(payload.message, 'warning');
      }
    };

    socket.on('ride:updated', onUpdated);
    socket.on('ride:location', onLocation);
    socket.on('ride:message', onMessage);
    socket.on('ride:no_drivers', onNoDrivers);

    return () => {
      socket.emit('ride:leave', activeRide._id);
      socket.off('ride:updated', onUpdated);
      socket.off('ride:location', onLocation);
      socket.off('ride:message', onMessage);
      socket.off('ride:no_drivers', onNoDrivers);
    };
  }, [socket, activeRide?._id]);

  const handleMapClick = ({ lat, lng }) => {
    if (activeRide) return;
    if (mapPickMode === 'pickup') {
      setPickup({ address: `Pinned Pickup (${lat.toFixed(4)}, ${lng.toFixed(4)})`, lat, lng });
    } else {
      setDestination({ address: `Pinned Drop (${lat.toFixed(4)}, ${lng.toFixed(4)})`, lat, lng });
    }
  };

  const handleUseMyGps = () => {
    if (!navigator.geolocation) {
      addToast('Geolocation is not supported by your browser.', 'warning');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        setPickup({ address: `My GPS Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`, lat, lng });
        addToast('Pickup updated to your current GPS coordinates.', 'success');
      },
      () => addToast('Location permission denied. Choose a preset or click the map.', 'info')
    );
  };

  const handleBookRide = async () => {
    setBookingLoading(true);
    try {
      const { data } = await api.post('/rides/book', {
        pickup,
        destination,
        vehicleCategory: selectedCategory,
        paymentMethod,
        promoCode,
      });
      setActiveRide(data.ride);
      addToast(data.message, data.driverFound ? 'success' : 'warning');
      fetchBookings();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBookingLoading(false);
    }
  };

  const handleRetryMatch = async () => {
    if (!activeRide) return;
    try {
      const { data } = await api.post(`/rides/${activeRide._id}/retry-match`);
      setActiveRide(data.ride);
      addToast(data.message, data.driverFound ? 'success' : 'warning');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    try {
      if (cancelTarget.type === 'ride') {
        await api.put(`/rides/${cancelTarget.id}/cancel`, { reason: 'Cancelled by rider' });
        addToast('Ride cancelled.', 'info');
      } else {
        const { data } = await api.put(`/bus-bookings/${cancelTarget.id}/cancel`, { reason: 'Cancelled by traveler' });
        addToast(data.message, 'info');
      }
      fetchBookings();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setCancelTarget(null);
    }
  };

  const handleSendChat = async (e) => {
    e.preventDefault();
    if (!chatText.trim() || !activeRide) return;
    try {
      await api.post(`/rides/${activeRide._id}/messages`, { text: chatText });
      setChatText('');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleDownloadInvoice = async (bookingType, bookingId, code) => {
    try {
      const { data } = await api.get(`/payments/invoice/${bookingType}/${bookingId}`);
      const content = [
        '================ RIDENOW TAX INVOICE ================',
        `Invoice No : ${data.payment?.invoiceNumber || `INV-${code}`}`,
        `Txn ID     : ${data.payment?.transactionId || 'CASH/PENDING'}`,
        `Booking    : ${code} (${bookingType.toUpperCase()})`,
        `Amount     : INR ${data.payment?.amount || data.booking?.fareBreakdown?.totalFare || data.booking?.totalAmount}`,
        `Status     : ${(data.payment?.status || data.booking?.paymentStatus || 'pending').toUpperCase()}`,
        `Date       : ${new Date().toLocaleString()}`,
        '====================================================',
      ].join('\n');
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Invoice-${code}.txt`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleProfileSave = async (e) => {
    e.preventDefault();
    try {
      await api.put('/riders/profile', {
        fullName: profileForm.fullName,
        mobile: profileForm.mobile,
        currentLocation: { lat: pickup.lat, lng: pickup.lng, address: profileForm.address },
      });
      await refreshMe();
      addToast('Profile updated!', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleSupportSubmit = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post('/riders/complaints', supportForm);
      setComplaints((prev) => [data.complaint, ...prev]);
      setSupportForm({ category: 'safety', subject: '', description: '' });
      addToast('Support ticket submitted.', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleRateRide = async (rideId) => {
    try {
      await api.post('/riders/reviews', {
        bookingType: 'ride',
        bookingId: rideId,
        rating: ratingVal,
        comment: ratingComment,
      });
      addToast('Review submitted!', 'success');
      setRatingComment('');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const vehicleIcon = (cat) => {
    if (cat === 'bike') return <Bike className="h-5 w-5 text-sky-400" aria-hidden="true" />;
    if (cat === 'auto') return <Zap className="h-5 w-5 text-amber-400" aria-hidden="true" />;
    return <Car className="h-5 w-5 text-blue-400" aria-hidden="true" />;
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      {/* Header Banner */}
      <div className="glass-card rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white">Welcome back, {user?.fullName}</h1>
          <p className="mt-1 text-xs text-slate-400 flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            Current location: {user?.currentLocation?.address || pickup.address}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'book', label: 'Local Ride', icon: Car },
            { id: 'history', label: 'Booking History', icon: History },
            { id: 'profile', label: 'Profile', icon: Settings },
            { id: 'support', label: 'Help & Support', icon: HelpCircle },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  tab === item.id
                    ? 'bg-blue-600 text-white shadow'
                    : 'border border-slate-700 bg-slate-900/70 text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
          <Link
            to="/buses"
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/30 bg-sky-500/10 px-3.5 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/20"
          >
            <Bus className="h-4 w-4" aria-hidden="true" />
            Book Bus Ticket
          </Link>
        </div>
      </div>

      {/* TAB 1: LOCAL RIDE BOOKING & LIVE TRACKING */}
      {tab === 'book' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Panel: Booking or Active Ride */}
          <div className="lg:col-span-5 space-y-5">
            {activeRide ? (
              <div className="glass-card rounded-3xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <span className={`inline-block rounded-full px-3 py-1 text-xs font-semibold uppercase ${STATUS_BADGE[activeRide.status] || 'bg-slate-700'}`}>
                      {activeRide.status.replace(/_/g, ' ')}
                    </span>
                    <h2 className="mt-2 text-lg font-bold text-white">
                      Booking {activeRide.bookingCode}
                    </h2>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-slate-400">Ride Start OTP</div>
                    <div className="font-mono text-xl font-extrabold text-sky-400">{activeRide.otpCode}</div>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#0B1220] p-4 text-xs space-y-2 border border-slate-800">
                  <div className="flex items-start gap-2">
                    <MapPin className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="text-slate-200">{activeRide.pickup.address}</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Navigation className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="text-slate-200">{activeRide.destination.address}</span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-800 text-slate-400">
                    <span>{activeRide.distanceKm} km · ~{activeRide.estimatedDurationMin} min</span>
                    <span className="font-bold text-white">₹{activeRide.fareBreakdown.totalFare}</span>
                  </div>
                </div>

                {activeRide.driverId ? (
                  <div className="rounded-2xl border border-sky-400/20 bg-blue-950/25 p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-600/30 text-sky-300 font-bold">
                        {activeRide.driverId.userId?.fullName?.charAt(0) || 'D'}
                      </div>
                      <div>
                        <div className="text-sm font-bold text-white">
                          {activeRide.driverId.userId?.fullName} · ★{activeRide.driverId.ratingAverage || 4.8}
                        </div>
                        <div className="text-xs text-slate-300">
                          {activeRide.vehicleId?.model} ({activeRide.vehicleId?.registrationNumber})
                        </div>
                        <div className="text-[11px] text-sky-300">ETA: ~{activeRide.etaMinutes || 4} mins</div>
                      </div>
                    </div>
                    <a
                      href={`tel:${activeRide.driverId.userId?.mobile || ''}`}
                      className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30"
                      aria-label="Call driver"
                    >
                      <Phone className="h-4 w-4" aria-hidden="true" />
                    </a>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200 flex items-center justify-between gap-3">
                    <span>Searching for nearest approved {activeRide.vehicleCategory} driver...</span>
                    <button
                      type="button"
                      onClick={handleRetryMatch}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 px-2.5 py-1.5 font-semibold hover:bg-amber-500/30"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Retry
                    </button>
                  </div>
                )}

                {/* In-app Rider <-> Driver Chat */}
                <div className="rounded-2xl border border-slate-800 bg-[#0B1220] p-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                    <MessageSquare className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                    Ride Chat (Private to Booking Participants)
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1.5 text-xs">
                    {(activeRide.messages || []).length === 0 ? (
                      <p className="text-slate-500 py-2">No messages yet.</p>
                    ) : (
                      activeRide.messages.map((m, idx) => (
                        <div
                          key={m._id || idx}
                          className={`rounded-lg px-2.5 py-1.5 ${
                            m.senderRole === 'rider' ? 'bg-blue-600/25 ml-6 text-white' : 'bg-slate-800 mr-6 text-slate-200'
                          }`}
                        >
                          <span className="font-semibold text-[10px] text-sky-300 block">{m.senderName}</span>
                          {m.text}
                        </div>
                      ))
                    )}
                  </div>
                  <form onSubmit={handleSendChat} className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      placeholder="Message your driver..."
                      className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                    />
                    <button type="submit" aria-label="Send message" className="rounded-lg bg-blue-600 px-3 py-1.5 text-white hover:bg-blue-500">
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </form>
                </div>

                {/* Actions: Pay or Cancel */}
                <div className="flex flex-wrap gap-2">
                  {activeRide.paymentStatus !== 'successful' && (
                    <button
                      type="button"
                      onClick={() => setPayModalRide(activeRide)}
                      className="btn-gradient flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs"
                    >
                      <CreditCard className="h-4 w-4" aria-hidden="true" />
                      Pay ₹{activeRide.fareBreakdown.totalFare}
                    </button>
                  )}
                  {!['ride_started', 'ride_completed', 'cancelled'].includes(activeRide.status) && (
                    <button
                      type="button"
                      onClick={() => setCancelTarget({ type: 'ride', id: activeRide._id })}
                      className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                    >
                      Cancel Ride
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="glass-card rounded-3xl p-6 space-y-4">
                <h2 className="text-lg font-bold text-white">Book a Local Ride</h2>

                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label htmlFor="ride-pickup" className="text-xs text-slate-300">Pickup Location</label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleUseMyGps}
                          className="text-[11px] text-sky-400 hover:underline"
                        >
                          Use My GPS
                        </button>
                        <button
                          type="button"
                          onClick={() => setMapPickMode('pickup')}
                          className={`text-[11px] ${mapPickMode === 'pickup' ? 'text-emerald-400 font-semibold' : 'text-slate-400'}`}
                        >
                          Pin on map
                        </button>
                      </div>
                    </div>
                    <select
                      id="ride-pickup"
                      value={pickup.address}
                      onChange={(e) => {
                        const found = PRESET_LOCATIONS.find((l) => l.label === e.target.value);
                        if (found) setPickup({ address: found.label, lat: found.lat, lng: found.lng });
                      }}
                      className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white"
                    >
                      {!PRESET_LOCATIONS.some((l) => l.label === pickup.address) && (
                        <option value={pickup.address}>{pickup.address}</option>
                      )}
                      {PRESET_LOCATIONS.map((l) => (
                        <option key={l.label} value={l.label}>{l.label}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label htmlFor="ride-drop" className="text-xs text-slate-300">Destination</label>
                      <button
                        type="button"
                        onClick={() => setMapPickMode('destination')}
                        className={`text-[11px] ${mapPickMode === 'destination' ? 'text-rose-400 font-semibold' : 'text-slate-400'}`}
                      >
                        Click map to set drop
                      </button>
                    </div>
                    <select
                      id="ride-drop"
                      value={destination.address}
                      onChange={(e) => {
                        const found = PRESET_LOCATIONS.find((l) => l.label === e.target.value);
                        if (found) setDestination({ address: found.label, lat: found.lat, lng: found.lng });
                      }}
                      className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white"
                    >
                      {!PRESET_LOCATIONS.some((l) => l.label === destination.address) && (
                        <option value={destination.address}>{destination.address}</option>
                      )}
                      {PRESET_LOCATIONS.map((l) => (
                        <option key={l.label} value={l.label}>{l.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                      placeholder="Promo (e.g. RIDENOW20)"
                      aria-label="Ride promo code"
                      className="flex-1 rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2 text-xs text-white uppercase"
                    />
                    <button
                      type="button"
                      onClick={fetchEstimates}
                      disabled={estimating}
                      className="rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-sky-300 hover:bg-slate-700"
                    >
                      {estimating ? 'Calculating...' : 'Calculate Fare'}
                    </button>
                  </div>
                </div>

                {/* Vehicle Categories & Dynamic Fare Breakdown */}
                <div className="space-y-2.5">
                  {estimates.map((est) => {
                    const active = selectedCategory === est.vehicleCategory;
                    return (
                      <button
                        key={est.vehicleCategory}
                        type="button"
                        onClick={() => setSelectedCategory(est.vehicleCategory)}
                        className={`w-full text-left rounded-2xl border p-3.5 transition ${
                          active
                            ? 'border-sky-400 bg-blue-600/20'
                            : 'border-slate-800 bg-[#0B1220] hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            {vehicleIcon(est.vehicleCategory)}
                            <div>
                              <div className="text-sm font-bold text-white">{est.displayName}</div>
                              <div className="text-[11px] text-slate-400">
                                {est.etaMinutes} min away · {est.distanceKm} km (~{est.estimatedDurationMin} min)
                              </div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-lg font-extrabold text-sky-400">₹{est.fareBreakdown.totalFare}</div>
                            {est.fareBreakdown.discountAmount > 0 && (
                              <div className="text-[10px] text-emerald-400">Saved ₹{est.fareBreakdown.discountAmount}</div>
                            )}
                          </div>
                        </div>
                        {active && (
                          <div className="mt-2.5 border-t border-slate-700/60 pt-2 text-[11px] text-slate-300 flex flex-wrap gap-x-4 gap-y-1">
                            <span>Base: ₹{est.fareBreakdown.baseFare}</span>
                            <span>Distance: ₹{est.fareBreakdown.distanceFare} (₹{est.fareBreakdown.perKmRate}/km)</span>
                            <span>Platform: ₹{est.fareBreakdown.platformFee}</span>
                            {est.fareBreakdown.nightSurcharge > 0 && <span>Night: ₹{est.fareBreakdown.nightSurcharge}</span>}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="ride-pay-method" className="text-xs text-slate-300">Payment Mode</label>
                  <select
                    id="ride-pay-method"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-xs text-white"
                  >
                    <option value="upi">UPI / Digital</option>
                    <option value="card">Card</option>
                    <option value="cash">Cash after Ride</option>
                  </select>
                </div>

                <button
                  type="button"
                  disabled={bookingLoading || estimates.length === 0}
                  onClick={handleBookRide}
                  className="btn-gradient w-full rounded-xl py-3.5 text-sm flex items-center justify-center gap-2"
                >
                  {bookingLoading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  Confirm {selectedCategory.toUpperCase()} Booking
                </button>
              </div>
            )}
          </div>

          {/* Right Panel: Live Map */}
          <div className="lg:col-span-7 space-y-4">
            <div className="glass-card rounded-3xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-white">
                  {activeRide ? 'Real-Time Ride Tracking Map' : 'Interactive Route & Pin Selection Map'}
                </h2>
                <span className="text-[11px] text-slate-400">
                  {activeRide ? 'Live Socket.IO GPS Updates' : `Click map to move ${mapPickMode}`}
                </span>
              </div>
              <RideMap
                pickup={activeRide ? activeRide.pickup : pickup}
                destination={activeRide ? activeRide.destination : destination}
                driverLocation={activeRide ? driverLocation : null}
                onMapClick={handleMapClick}
                heightClass="h-80 lg:h-[460px]"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: BOOKING HISTORY & INVOICES */}
      {tab === 'history' && (
        <div className="space-y-6">
          <section className="glass-card rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 id="rides-history-heading" className="text-lg font-bold text-white">Local Ride History</h2>
              <button type="button" onClick={fetchBookings} className="text-xs text-sky-400 hover:underline">
                Refresh
              </button>
            </div>
            <div tabIndex={0} role="region" aria-labelledby="rides-history-heading" className="table-wrapper">
              <table className="rn-table rn-table-responsive">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Route</th>
                    <th>Vehicle / Driver</th>
                    <th>Fare</th>
                    <th>Status</th>
                    <th>Payment</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingHistory ? (
                    <tr><td colSpan={7} className="text-center py-6 text-slate-400">Loading rides...</td></tr>
                  ) : rideHistory.length === 0 ? (
                    <tr><td colSpan={7} className="text-center py-6 text-slate-400">No rides booked yet.</td></tr>
                  ) : (
                    rideHistory.map((r) => (
                      <tr key={r._id}>
                        <th data-label="Code" className="font-mono text-sky-300">{r.bookingCode}</th>
                        <td data-label="Route" className="text-xs">
                          <div className="font-medium text-white">{r.pickup?.address}</div>
                          <div className="text-slate-400">→ {r.destination?.address} ({r.distanceKm} km)</div>
                        </td>
                        <td data-label="Driver" className="text-xs">
                          <div className="uppercase font-semibold">{r.vehicleCategory}</div>
                          <div className="text-slate-400">{r.driverId?.userId?.fullName || 'Unassigned'}</div>
                        </td>
                        <td data-label="Fare" className="font-bold text-white">₹{r.fareBreakdown?.totalFare}</td>
                        <td data-label="Status">
                          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_BADGE[r.status] || ''}`}>
                            {r.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td data-label="Payment" className="text-xs capitalize">{r.paymentStatus}</td>
                        <td data-label="Actions" className="space-x-2 whitespace-nowrap">
                          {r.status === 'ride_completed' && r.paymentStatus !== 'successful' && (
                            <button type="button" onClick={() => setPayModalRide(r)} className="text-xs text-sky-400 hover:underline">
                              Pay Now
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDownloadInvoice('ride', r._id, r.bookingCode)}
                            className="inline-flex items-center gap-1 text-xs text-emerald-400 hover:underline"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            Invoice
                          </button>
                          {r.status === 'ride_completed' && (
                            <button
                              type="button"
                              onClick={() => handleRateRide(r._id)}
                              className="inline-flex items-center gap-1 text-xs text-amber-300 hover:underline"
                            >
                              <Star className="h-3.5 w-3.5" aria-hidden="true" />
                              Rate 5★
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="glass-card rounded-3xl p-6 space-y-4">
            <h2 id="bus-history-heading" className="text-lg font-bold text-white">Bus Ticket Reservations</h2>
            <div tabIndex={0} role="region" aria-labelledby="bus-history-heading" className="table-wrapper">
              <table className="rn-table rn-table-responsive">
                <thead>
                  <tr>
                    <th>Ref</th>
                    <th>Route &amp; Date</th>
                    <th>Bus</th>
                    <th>Seats</th>
                    <th>Total</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {busHistory.length === 0 ? (
                    <tr><td colSpan={7} className="text-center py-6 text-slate-400">No bus reservations yet.</td></tr>
                  ) : (
                    busHistory.map((b) => (
                      <tr key={b._id}>
                        <th data-label="Ref" className="font-mono text-sky-300">{b.bookingReference}</th>
                        <td data-label="Route" className="text-xs">
                          <div className="font-semibold text-white">{b.routeId?.originCity} → {b.routeId?.destinationCity}</div>
                          <div className="text-slate-400">{b.scheduleId?.journeyDate} · {b.scheduleId?.departureTime}</div>
                        </td>
                        <td data-label="Bus" className="text-xs">{b.busId?.busName}</td>
                        <td data-label="Seats" className="font-semibold text-sky-300">{b.seats?.join(', ')}</td>
                        <td data-label="Total" className="font-bold text-white">₹{b.totalAmount}</td>
                        <td data-label="Status">
                          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            b.bookingStatus === 'confirmed' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                          }`}>
                            {b.bookingStatus}
                          </span>
                        </td>
                        <td data-label="Actions" className="space-x-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleDownloadInvoice('bus', b._id, b.bookingReference)}
                            className="inline-flex items-center gap-1 text-xs text-emerald-400 hover:underline"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            Invoice
                          </button>
                          {b.bookingStatus === 'confirmed' && (
                            <button
                              type="button"
                              onClick={() => setCancelTarget({ type: 'bus', id: b._id })}
                              className="text-xs text-rose-400 hover:underline"
                            >
                              Cancel Ticket
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: PROFILE SETTINGS */}
      {tab === 'profile' && (
        <div className="glass-card max-w-xl rounded-3xl p-6 space-y-4">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <User className="h-5 w-5 text-sky-400" aria-hidden="true" />
            Rider Profile Settings
          </h2>
          <form onSubmit={handleProfileSave} className="space-y-4">
            <div>
              <label htmlFor="prof-name" className="block text-xs text-slate-300 mb-1">Full Name</label>
              <input id="prof-name" required value={profileForm.fullName} onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-4 py-2.5 text-sm text-white" />
            </div>
            <div>
              <label htmlFor="prof-mobile" className="block text-xs text-slate-300 mb-1">Mobile Number</label>
              <input id="prof-mobile" required value={profileForm.mobile} onChange={(e) => setProfileForm({ ...profileForm, mobile: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-4 py-2.5 text-sm text-white" />
            </div>
            <div>
              <label htmlFor="prof-addr" className="block text-xs text-slate-300 mb-1">Default Location Label</label>
              <input id="prof-addr" value={profileForm.address} onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-4 py-2.5 text-sm text-white" />
            </div>
            <button type="submit" className="btn-gradient rounded-xl px-6 py-2.5 text-sm">Save Profile</button>
          </form>
        </div>
      )}

      {/* TAB 4: HELP & SAFETY SUPPORT */}
      {tab === 'support' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="glass-card rounded-3xl p-6 space-y-4">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-amber-400" aria-hidden="true" />
              Report an Issue or Safety Incident
            </h2>
            <form onSubmit={handleSupportSubmit} className="space-y-4">
              <div>
                <label htmlFor="sup-cat" className="block text-xs text-slate-300 mb-1">Category</label>
                <select id="sup-cat" value={supportForm.category} onChange={(e) => setSupportForm({ ...supportForm, category: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white">
                  <option value="safety">Safety Incident</option>
                  <option value="fare_dispute">Fare Dispute</option>
                  <option value="driver_behavior">Driver Behavior</option>
                  <option value="bus_delay">Bus Delay / Amenity</option>
                  <option value="other">Other Support</option>
                </select>
              </div>
              <div>
                <label htmlFor="sup-sub" className="block text-xs text-slate-300 mb-1">Subject</label>
                <input id="sup-sub" required value={supportForm.subject} onChange={(e) => setSupportForm({ ...supportForm, subject: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
              </div>
              <div>
                <label htmlFor="sup-desc" className="block text-xs text-slate-300 mb-1">Description</label>
                <textarea id="sup-desc" rows={3} required value={supportForm.description} onChange={(e) => setSupportForm({ ...supportForm, description: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
              </div>
              <button type="submit" className="btn-gradient rounded-xl px-5 py-2.5 text-sm">Submit Ticket</button>
            </form>
          </div>

          <div className="glass-card rounded-3xl p-6 space-y-3">
            <h2 className="text-lg font-bold text-white">Your Support Tickets</h2>
            {complaints.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">No tickets submitted.</p>
            ) : (
              complaints.map((c) => (
                <div key={c._id} className="rounded-xl border border-slate-800 bg-[#0B1220] p-3.5 text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="font-bold text-white">{c.subject}</span>
                    <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] uppercase text-sky-300">{c.status}</span>
                  </div>
                  <p className="text-slate-400">{c.description}</p>
                  {c.adminNotes && <p className="text-emerald-300">Admin Note: {c.adminNotes}</p>}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Payment Modal for Ride */}
      {payModalRide && (
        <PaymentModal
          open={Boolean(payModalRide)}
          onClose={() => setPayModalRide(null)}
          bookingType="ride"
          bookingId={payModalRide._id}
          amount={payModalRide.fareBreakdown?.totalFare || 0}
          title={`Pay for Ride ${payModalRide.bookingCode}`}
          onSuccess={() => {
            setPayModalRide(null);
            fetchBookings();
          }}
        />
      )}

      {/* Confirm Cancellation Dialog */}
      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title={cancelTarget?.type === 'bus' ? 'Cancel Bus Ticket?' : 'Cancel Local Ride?'}
        message={
          cancelTarget?.type === 'bus'
            ? 'Your seats will be released and eligible refund will be processed per operator policy.'
            : 'Are you sure you want to cancel this ride booking?'
        }
        confirmLabel="Yes, Cancel Booking"
        danger
        onConfirm={handleConfirmCancel}
        onClose={() => setCancelTarget(null)}
      />
    </div>
  );
}
