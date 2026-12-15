import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  DollarSign,
  History,
  MapPin,
  MessageSquare,
  Navigation,
  Power,
  Send,
  Settings,
  ShieldAlert,
  Star,
  XCircle,
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import RideMap from '../../components/RideMap';

export default function DriverDashboard() {
  const { user, socket } = useAuth();
  const { addToast } = useToast();

  const [tab, setTab] = useState('live'); // live | history | profile
  const [driver, setDriver] = useState(null);
  const [vehicle, setVehicle] = useState(null);
  const [incomingRequests, setIncomingRequests] = useState([]);
  const [activeRide, setActiveRide] = useState(null);
  const [history, setHistory] = useState([]);
  const [summary, setSummary] = useState({ totalEarnings: 0, completedRidesCount: 0, ratingAverage: 4.8 });
  const [otpInput, setOtpInput] = useState('');
  const [chatText, setChatText] = useState('');
  const [profileForm, setProfileForm] = useState({ fullName: '', mobile: '', address: '', vehicleModel: '', vehicleColor: '' });

  const loadDriverData = async () => {
    try {
      const [profRes, reqRes, histRes] = await Promise.all([
        api.get('/drivers/profile'),
        api.get('/drivers/requests'),
        api.get('/drivers/history'),
      ]);
      setDriver(profRes.data.driver);
      setVehicle(profRes.data.vehicle);
      setProfileForm({
        fullName: profRes.data.driver?.userId?.fullName || '',
        mobile: profRes.data.driver?.userId?.mobile || '',
        address: profRes.data.driver?.address || '',
        vehicleModel: profRes.data.vehicle?.model || '',
        vehicleColor: profRes.data.vehicle?.color || '',
      });
      setIncomingRequests(reqRes.data.incomingRequests || []);
      setActiveRide(reqRes.data.activeRide || null);
      setHistory(histRes.data.rides || []);
      setSummary(histRes.data.summary || {});
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  useEffect(() => {
    loadDriverData();
  }, []);

  useEffect(() => {
    if (!socket) return;
    const onRideReq = (ride) => {
      addToast(`New ${ride.vehicleCategory} ride request: ${ride.pickup?.address}`, 'info');
      loadDriverData();
    };
    const onRideUpdated = (ride) => {
      if (activeRide && ride._id === activeRide._id) {
        setActiveRide(ride.status === 'ride_completed' || ride.status === 'cancelled' ? null : ride);
      }
      loadDriverData();
    };
    const onMessage = ({ rideId, message }) => {
      setActiveRide((prev) =>
        prev && prev._id === rideId ? { ...prev, messages: [...(prev.messages || []), message] } : prev
      );
    };

    socket.on('driver:ride_request', onRideReq);
    socket.on('ride:updated', onRideUpdated);
    socket.on('ride:message', onMessage);
    return () => {
      socket.off('driver:ride_request', onRideReq);
      socket.off('ride:updated', onRideUpdated);
      socket.off('ride:message', onMessage);
    };
  }, [socket, activeRide?._id]);

  useEffect(() => {
    if (!socket || !activeRide?._id) return;
    socket.emit('ride:join', activeRide._id);
    return () => socket.emit('ride:leave', activeRide._id);
  }, [socket, activeRide?._id]);

  const toggleOnline = async () => {
    if (!driver) return;
    try {
      const { data } = await api.put('/drivers/availability', { isOnline: !driver.isOnline });
      setDriver(data.driver);
      addToast(data.message, 'success');
      loadDriverData();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleAccept = async (rideId) => {
    try {
      const { data } = await api.put(`/drivers/requests/${rideId}/accept`);
      setActiveRide(data.ride);
      setIncomingRequests([]);
      addToast('Ride accepted! Head to pickup location.', 'success');
      loadDriverData();
    } catch (err) {
      addToast(err.message, 'error');
      loadDriverData();
    }
  };

  const handleReject = async (rideId) => {
    try {
      const { data } = await api.put(`/drivers/requests/${rideId}/reject`);
      addToast(data.message, 'info');
      loadDriverData();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleRideStatus = async (status) => {
    if (!activeRide) return;
    try {
      const payload = { status };
      if (status === 'ride_started' && otpInput) payload.otpCode = otpInput;
      const { data } = await api.put(`/drivers/rides/${activeRide._id}/status`, payload);
      addToast(data.message, 'success');
      setOtpInput('');
      if (status === 'ride_completed') {
        setActiveRide(null);
      } else {
        setActiveRide(data.ride);
      }
      loadDriverData();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const simulateStepLocation = async () => {
    if (!activeRide) return;
    const target = activeRide.status === 'ride_started' ? activeRide.destination : activeRide.pickup;
    const curLng = driver?.currentLocation?.coordinates?.[0] || activeRide.pickup.lng;
    const curLat = driver?.currentLocation?.coordinates?.[1] || activeRide.pickup.lat;
    const nextLat = Number(((curLat + target.lat) / 2).toFixed(5));
    const nextLng = Number(((curLng + target.lng) / 2).toFixed(5));

    try {
      await api.put('/drivers/location', { lat: nextLat, lng: nextLng, speedKmh: 34 });
      setDriver((prev) =>
        prev ? { ...prev, currentLocation: { ...prev.currentLocation, coordinates: [nextLng, nextLat] } } : prev
      );
      addToast('Live GPS location broadcast to rider.', 'info');
    } catch (err) {
      addToast(err.message, 'error');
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

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      await api.put('/drivers/profile', profileForm);
      addToast('Driver & vehicle profile updated.', 'success');
      loadDriverData();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const driverLatLng = driver?.currentLocation?.coordinates
    ? { lat: driver.currentLocation.coordinates[1], lng: driver.currentLocation.coordinates[0] }
    : null;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      {/* Driver Status Banner */}
      {driver && driver.approvalStatus !== 'approved' && (
        <div role="alert" className="rounded-2xl border border-amber-500/40 bg-amber-500/15 p-4 flex items-start gap-3">
          <ShieldAlert className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-sm text-amber-100">
            <div className="font-bold uppercase">Account Status: {driver.approvalStatus}</div>
            <p className="text-xs text-amber-200/90 mt-0.5">
              {driver.approvalStatus === 'pending'
                ? 'Your licence and vehicle documents are under administrator review. You can go online once approved.'
                : driver.rejectionReason || 'Contact RideNow administration for further details.'}
            </p>
          </div>
        </div>
      )}

      {/* Header & Availability */}
      <div className="glass-card rounded-3xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white">Driver Partner Console — {user?.fullName}</h1>
          <p className="text-xs text-slate-400 mt-1">
            {vehicle ? `${vehicle.category.toUpperCase()} · ${vehicle.model} (${vehicle.registrationNumber})` : 'Vehicle loading...'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={!driver || driver.approvalStatus !== 'approved'}
            onClick={toggleOnline}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
              driver?.isOnline
                ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                : 'border border-slate-600 bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-50'
            }`}
          >
            <Power className="h-4 w-4" aria-hidden="true" />
            {driver?.isOnline ? 'Online · Accepting Rides' : 'Offline · Go Online'}
          </button>

          {[
            { id: 'live', label: 'Live Dispatch', icon: Navigation },
            { id: 'history', label: 'Earnings & Trips', icon: History },
            { id: 'profile', label: 'Profile & Vehicle', icon: Settings },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold ${
                  tab === t.id ? 'bg-blue-600 text-white' : 'border border-slate-700 bg-slate-900/70 text-slate-300'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <DollarSign className="h-4 w-4 text-emerald-400" aria-hidden="true" /> Total Earnings
          </div>
          <div className="mt-1 text-2xl font-extrabold text-white">₹{summary.totalEarnings || 0}</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-sky-400" aria-hidden="true" /> Completed Rides
          </div>
          <div className="mt-1 text-2xl font-extrabold text-white">{summary.completedRidesCount || 0}</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <Star className="h-4 w-4 text-amber-400" aria-hidden="true" /> Driver Rating
          </div>
          <div className="mt-1 text-2xl font-extrabold text-white">{summary.ratingAverage || 4.8} ★</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <Clock className="h-4 w-4 text-blue-400" aria-hidden="true" /> Approval Status
          </div>
          <div className="mt-1 text-lg font-bold uppercase text-sky-300">{driver?.approvalStatus || '—'}</div>
        </div>
      </div>

      {/* TAB 1: LIVE DISPATCH & ACTIVE RIDE */}
      {tab === 'live' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-4">
            {/* Incoming Requests */}
            {incomingRequests.length > 0 && (
              <div className="space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wider text-sky-400">Incoming Ride Request</h2>
                {incomingRequests.map((reqRide) => (
                  <div key={reqRide._id} className="glass-card rounded-2xl border-sky-400/50 p-5 space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="font-mono text-xs font-bold text-sky-300">{reqRide.bookingCode}</span>
                      <span className="text-lg font-extrabold text-emerald-400">
                        Est. ₹{reqRide.fareBreakdown?.totalFare}
                      </span>
                    </div>
                    <div className="text-xs space-y-1.5">
                      <div className="flex items-start gap-2">
                        <MapPin className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
                        <span>Pickup: {reqRide.pickup?.address}</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <Navigation className="h-4 w-4 text-rose-400 shrink-0" aria-hidden="true" />
                        <span>Drop: {reqRide.destination?.address}</span>
                      </div>
                      <p className="text-slate-400">
                        Rider: {reqRide.riderId?.fullName} · {reqRide.distanceKm} km (~{reqRide.estimatedDurationMin} min)
                      </p>
                    </div>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleAccept(reqRide._id)}
                        className="btn-gradient flex-1 rounded-xl py-2.5 text-xs flex items-center justify-center gap-1"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Accept Ride
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReject(reqRide._id)}
                        className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 flex items-center gap-1"
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" /> Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Active Ride Controls */}
            {activeRide ? (
              <div className="glass-card rounded-3xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold text-white">Active Ride {activeRide.bookingCode}</h2>
                  <span className="rounded-full bg-blue-600/25 px-3 py-1 text-xs font-semibold uppercase text-sky-300">
                    {activeRide.status.replace(/_/g, ' ')}
                  </span>
                </div>

                <div className="rounded-2xl bg-[#0B1220] p-4 text-xs space-y-2 border border-slate-800">
                  <div className="text-slate-300">
                    <span className="text-slate-400">Rider:</span> {activeRide.riderId?.fullName} ({activeRide.riderId?.mobile})
                  </div>
                  <div className="text-emerald-300">Pickup: {activeRide.pickup?.address}</div>
                  <div className="text-rose-300">Drop: {activeRide.destination?.address}</div>
                  <div className="flex justify-between pt-2 border-t border-slate-800 font-semibold">
                    <span>Fare (Backend Locked)</span>
                    <span className="text-sky-400">₹{activeRide.fareBreakdown?.totalFare} (Earn ₹{activeRide.fareBreakdown?.driverEarnings})</span>
                  </div>
                </div>

                {/* Lifecycle Transitions */}
                <div className="space-y-2">
                  {activeRide.status === 'driver_accepted' && (
                    <button
                      type="button"
                      onClick={() => handleRideStatus('driver_arriving')}
                      className="btn-gradient w-full rounded-xl py-2.5 text-xs"
                    >
                      Mark Arriving at Pickup
                    </button>
                  )}

                  {(activeRide.status === 'driver_accepted' || activeRide.status === 'driver_arriving') && (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value)}
                        placeholder={`Rider OTP (${activeRide.otpCode})`}
                        aria-label="Rider 4-digit start OTP"
                        className="flex-1 rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={() => handleRideStatus('ride_started')}
                        className="btn-gradient rounded-xl px-4 py-2 text-xs"
                      >
                        Start Ride
                      </button>
                    </div>
                  )}

                  {activeRide.status === 'ride_started' && (
                    <button
                      type="button"
                      onClick={() => handleRideStatus('ride_completed')}
                      className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 py-3 text-xs font-bold text-white"
                    >
                      Complete Ride &amp; Credit Earnings
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={simulateStepLocation}
                    className="w-full rounded-xl border border-sky-400/30 bg-sky-500/10 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/20"
                  >
                    Broadcast Live GPS Step Toward Target
                  </button>
                </div>

                {/* Chat with Rider */}
                <div className="rounded-2xl border border-slate-800 bg-[#0B1220] p-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                    <MessageSquare className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                    Chat with Rider
                  </div>
                  <div className="max-h-32 overflow-y-auto space-y-1.5 text-xs">
                    {(activeRide.messages || []).map((m, idx) => (
                      <div
                        key={m._id || idx}
                        className={`rounded-lg px-2.5 py-1.5 ${
                          m.senderRole === 'driver' ? 'bg-blue-600/25 ml-6 text-white' : 'bg-slate-800 mr-6 text-slate-200'
                        }`}
                      >
                        {m.text}
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handleSendChat} className="flex gap-2">
                    <input
                      type="text"
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      placeholder="Send message..."
                      className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                    />
                    <button type="submit" aria-label="Send message" className="rounded-lg bg-blue-600 px-3 py-1.5 text-white">
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </form>
                </div>
              </div>
            ) : incomingRequests.length === 0 ? (
              <div className="glass-card rounded-3xl p-8 text-center">
                <Navigation className="mx-auto h-8 w-8 text-slate-500" aria-hidden="true" />
                <h2 className="mt-3 text-base font-bold text-white">
                  {driver?.isOnline ? 'Waiting for Ride Requests' : 'You are Currently Offline'}
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  {driver?.isOnline
                    ? 'Nearby rider bookings matching your vehicle category will appear here automatically.'
                    : 'Toggle "Go Online" above to start receiving ride requests.'}
                </p>
              </div>
            ) : null}
          </div>

          <div className="lg:col-span-7">
            <div className="glass-card rounded-3xl p-4 space-y-3">
              <div className="flex justify-between items-center">
                <h2 className="text-sm font-bold text-white">Navigation &amp; Position Map</h2>
                <button type="button" onClick={loadDriverData} className="text-xs text-sky-400 hover:underline">
                  Refresh Dispatch
                </button>
              </div>
              <RideMap
                pickup={activeRide?.pickup || incomingRequests[0]?.pickup}
                destination={activeRide?.destination || incomingRequests[0]?.destination}
                driverLocation={driverLatLng}
                heightClass="h-80 lg:h-[430px]"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: HISTORY & EARNINGS */}
      {tab === 'history' && (
        <div className="glass-card rounded-3xl p-6 space-y-4">
          <h2 id="driver-history-title" className="text-lg font-bold text-white">Completed &amp; Assigned Rides</h2>
          <div tabIndex={0} role="region" aria-labelledby="driver-history-title" className="table-wrapper">
            <table className="rn-table rn-table-responsive">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Rider</th>
                  <th>Route</th>
                  <th>Total Fare</th>
                  <th>Your Earnings</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {history.length === 0 ? (
                  <tr><td colSpan={6} className="text-center py-6 text-slate-400">No rides yet.</td></tr>
                ) : (
                  history.map((r) => (
                    <tr key={r._id}>
                      <th data-label="Code" className="font-mono text-sky-300">{r.bookingCode}</th>
                      <td data-label="Rider" className="text-xs">{r.riderId?.fullName}</td>
                      <td data-label="Route" className="text-xs">{r.pickup?.address} → {r.destination?.address}</td>
                      <td data-label="Fare">₹{r.fareBreakdown?.totalFare}</td>
                      <td data-label="Earnings" className="font-bold text-emerald-400">₹{r.fareBreakdown?.driverEarnings}</td>
                      <td data-label="Status" className="text-xs uppercase">{r.status.replace(/_/g, ' ')}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: PROFILE & VEHICLE */}
      {tab === 'profile' && (
        <div className="glass-card max-w-xl rounded-3xl p-6 space-y-4">
          <h2 className="text-lg font-bold text-white">Manage Driver &amp; Vehicle Info</h2>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label htmlFor="dp-name" className="block text-xs text-slate-300 mb-1">Full Name</label>
              <input id="dp-name" required value={profileForm.fullName} onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
            </div>
            <div>
              <label htmlFor="dp-mob" className="block text-xs text-slate-300 mb-1">Mobile</label>
              <input id="dp-mob" required value={profileForm.mobile} onChange={(e) => setProfileForm({ ...profileForm, mobile: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
            </div>
            <div>
              <label htmlFor="dp-addr" className="block text-xs text-slate-300 mb-1">Address</label>
              <input id="dp-addr" required value={profileForm.address} onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="dp-model" className="block text-xs text-slate-300 mb-1">Vehicle Model</label>
                <input id="dp-model" value={profileForm.vehicleModel} onChange={(e) => setProfileForm({ ...profileForm, vehicleModel: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
              </div>
              <div>
                <label htmlFor="dp-color" className="block text-xs text-slate-300 mb-1">Color</label>
                <input id="dp-color" value={profileForm.vehicleColor} onChange={(e) => setProfileForm({ ...profileForm, vehicleColor: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
              </div>
            </div>
            <button type="submit" className="btn-gradient rounded-xl px-5 py-2.5 text-sm">Save Changes</button>
          </form>
        </div>
      )}
    </div>
  );
}
