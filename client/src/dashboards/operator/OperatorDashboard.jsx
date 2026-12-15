import { useEffect, useState } from 'react';
import { Bus, Calendar, DollarSign, Map, Plus, ShieldAlert, Ticket, Trash2, Users } from 'lucide-react';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';

export default function OperatorDashboard() {
  const { addToast } = useToast();
  const [tab, setTab] = useState('buses'); // buses | routes | schedules | reservations
  const [data, setData] = useState({ operator: null, stats: {}, buses: [], routes: [], schedules: [], bookings: [] });
  const [loading, setLoading] = useState(true);

  const [busForm, setBusForm] = useState({
    busName: '',
    busNumber: '',
    busType: 'AC Seater',
    totalSeats: 32,
    amenities: 'AC, Wi-Fi, USB Charging',
  });
  const [busPhotos, setBusPhotos] = useState(null);

  const [routeForm, setRouteForm] = useState({
    originCity: '',
    destinationCity: '',
    distanceKm: 250,
    estimatedDurationMin: 300,
    stopsText: '',
  });

  const [scheduleForm, setScheduleForm] = useState({
    busId: '',
    routeId: '',
    journeyDate: new Date().toISOString().slice(0, 10),
    departureTime: '09:00',
    arrivalTime: '14:30',
    basePrice: 750,
  });

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const res = await api.get('/operators/dashboard');
      setData(res.data);
      if (res.data.buses?.length && !scheduleForm.busId) {
        setScheduleForm((s) => ({ ...s, busId: res.data.buses[0]._id }));
      }
      if (res.data.routes?.length && !scheduleForm.routeId) {
        setScheduleForm((s) => ({ ...s, routeId: res.data.routes[0]._id }));
      }
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleAddBus = async (e) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      Object.entries(busForm).forEach(([k, v]) => fd.append(k, v));
      if (busPhotos) {
        Array.from(busPhotos).forEach((f) => fd.append('photos', f));
      }
      await api.post('/operators/buses', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      addToast('Bus added successfully!', 'success');
      setBusForm({ busName: '', busNumber: '', busType: 'AC Seater', totalSeats: 32, amenities: 'AC, Wi-Fi, USB Charging' });
      loadDashboard();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleDeleteBus = async (busId) => {
    try {
      await api.delete(`/operators/buses/${busId}`);
      addToast('Bus removed.', 'info');
      loadDashboard();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleAddRoute = async (e) => {
    e.preventDefault();
    try {
      const intermediateStops = routeForm.stopsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((city, idx) => ({
          city,
          stopName: `${city} Hub`,
          arrivalOffsetMin: (idx + 1) * 90,
          kmFromOrigin: (idx + 1) * 85,
        }));

      await api.post('/operators/routes', {
        originCity: routeForm.originCity,
        destinationCity: routeForm.destinationCity,
        distanceKm: Number(routeForm.distanceKm),
        estimatedDurationMin: Number(routeForm.estimatedDurationMin),
        intermediateStops,
      });
      addToast('Route created!', 'success');
      setRouteForm({ originCity: '', destinationCity: '', distanceKm: 250, estimatedDurationMin: 300, stopsText: '' });
      loadDashboard();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleAddSchedule = async (e) => {
    e.preventDefault();
    try {
      await api.post('/operators/schedules', scheduleForm);
      addToast('Bus schedule published!', 'success');
      loadDashboard();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleCancelReservation = async (bookingId) => {
    try {
      const res = await api.put(`/bus-bookings/${bookingId}/cancel`, { reason: 'Cancelled by operator' });
      addToast(res.data.message, 'info');
      loadDashboard();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const isApproved = data.operator?.approvalStatus === 'approved';

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      {data.operator && !isApproved && (
        <div role="alert" className="rounded-2xl border border-amber-500/40 bg-amber-500/15 p-4 flex items-start gap-3">
          <ShieldAlert className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-sm text-amber-100">
            <div className="font-bold uppercase">Operator Status: {data.operator.approvalStatus}</div>
            <p className="text-xs mt-0.5">
              Only approved operators can publish buses, routes, and schedules.
            </p>
          </div>
        </div>
      )}

      <div className="glass-card rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white">{data.operator?.operatorName || 'Bus Operator'} Console</h1>
          <p className="text-xs text-slate-400 mt-1">
            Permit: {data.operator?.businessIdNumber} · Contact: {data.operator?.contactPerson}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'buses', label: 'Fleet & Buses', icon: Bus },
            { id: 'routes', label: 'Routes', icon: Map },
            { id: 'schedules', label: 'Schedules', icon: Calendar },
            { id: 'reservations', label: 'Reservations', icon: Ticket },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                  tab === item.id ? 'bg-blue-600 text-white' : 'border border-slate-700 bg-slate-900/70 text-slate-300'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400">Total Buses</div>
          <div className="mt-1 text-2xl font-extrabold text-white">{data.stats?.totalBuses || 0}</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400">Active Schedules</div>
          <div className="mt-1 text-2xl font-extrabold text-sky-400">{data.stats?.activeSchedules || 0}</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400">Confirmed Bookings</div>
          <div className="mt-1 text-2xl font-extrabold text-white">{data.stats?.totalBookings || 0}</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1"><Users className="h-3.5 w-3.5" aria-hidden="true" /> Available Seats</div>
          <div className="mt-1 text-2xl font-extrabold text-white">{data.stats?.availableSeats || 0}</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1"><DollarSign className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" /> Revenue</div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-400">₹{data.stats?.revenue || 0}</div>
        </div>
      </div>

      {loading ? (
        <div className="h-40 animate-pulse rounded-3xl bg-[#111C30]" />
      ) : (
        <>
          {tab === 'buses' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="lg:col-span-5 glass-card rounded-3xl p-6 space-y-4">
                <h2 className="text-lg font-bold text-white flex items-center gap-2"><Plus className="h-5 w-5 text-sky-400" aria-hidden="true" /> Add New Bus</h2>
                <form onSubmit={handleAddBus} className="space-y-3">
                  <input required placeholder="Bus Name (e.g. GreenLine Volvo)" value={busForm.busName} onChange={(e) => setBusForm({ ...busForm, busName: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
                  <div className="grid grid-cols-2 gap-3">
                    <input required placeholder="Bus Number (KA01...)" value={busForm.busNumber} onChange={(e) => setBusForm({ ...busForm, busNumber: e.target.value })} className="rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white uppercase" />
                    <select value={busForm.busType} onChange={(e) => setBusForm({ ...busForm, busType: e.target.value })} className="rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2.5 text-sm text-white">
                      <option>AC Seater</option>
                      <option>AC Sleeper</option>
                      <option>Volvo Multi-Axle</option>
                      <option>Non-AC Seater</option>
                      <option>Electric Coach</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <input type="number" min={12} max={60} required value={busForm.totalSeats} onChange={(e) => setBusForm({ ...busForm, totalSeats: e.target.value })} className="rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
                    <input placeholder="Amenities (comma-sep)" value={busForm.amenities} onChange={(e) => setBusForm({ ...busForm, amenities: e.target.value })} className="rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
                  </div>
                  <input type="file" multiple accept="image/*" onChange={(e) => setBusPhotos(e.target.files)} className="w-full text-xs text-slate-300 file:mr-2 file:rounded-lg file:border-0 file:bg-blue-600/20 file:px-3 file:py-1.5 file:text-sky-300" />
                  <button type="submit" disabled={!isApproved} className="btn-gradient w-full rounded-xl py-2.5 text-sm">Add Bus to Fleet</button>
                </form>
              </div>

              <div className="lg:col-span-7 glass-card rounded-3xl p-6 space-y-4">
                <h2 className="text-lg font-bold text-white">Your Fleet ({data.buses.length})</h2>
                <div className="space-y-3">
                  {data.buses.map((b) => (
                    <div key={b._id} className="rounded-2xl border border-slate-800 bg-[#0B1220] p-4 flex items-center justify-between gap-4">
                      <div>
                        <div className="font-bold text-white">{b.busName} <span className="text-xs font-mono text-sky-400">({b.busNumber})</span></div>
                        <div className="text-xs text-slate-400">{b.busType} · {b.totalSeats} Seats · {b.amenities?.join(', ')}</div>
                      </div>
                      <button type="button" onClick={() => handleDeleteBus(b._id)} aria-label={`Remove ${b.busName}`} className="rounded-lg p-2 text-rose-400 hover:bg-rose-500/15">
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'routes' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="lg:col-span-5 glass-card rounded-3xl p-6 space-y-4">
                <h2 className="text-lg font-bold text-white">Create Bus Route</h2>
                <form onSubmit={handleAddRoute} className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <input required placeholder="Origin City" value={routeForm.originCity} onChange={(e) => setRouteForm({ ...routeForm, originCity: e.target.value })} className="rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
                    <input required placeholder="Destination City" value={routeForm.destinationCity} onChange={(e) => setRouteForm({ ...routeForm, destinationCity: e.target.value })} className="rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <input type="number" required placeholder="Distance (km)" value={routeForm.distanceKm} onChange={(e) => setRouteForm({ ...routeForm, distanceKm: e.target.value })} className="rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
                    <input type="number" required placeholder="Duration (mins)" value={routeForm.estimatedDurationMin} onChange={(e) => setRouteForm({ ...routeForm, estimatedDurationMin: e.target.value })} className="rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
                  </div>
                  <input placeholder="Intermediate Stops (comma-separated cities)" value={routeForm.stopsText} onChange={(e) => setRouteForm({ ...routeForm, stopsText: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
                  <button type="submit" disabled={!isApproved} className="btn-gradient w-full rounded-xl py-2.5 text-sm">Publish Route</button>
                </form>
              </div>
              <div className="lg:col-span-7 glass-card rounded-3xl p-6 space-y-3">
                <h2 className="text-lg font-bold text-white">Active Routes ({data.routes.length})</h2>
                {data.routes.map((rt) => (
                  <div key={rt._id} className="rounded-2xl border border-slate-800 bg-[#0B1220] p-4">
                    <div className="font-bold text-white">{rt.routeName}</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {rt.distanceKm} km · ~{Math.round(rt.estimatedDurationMin / 60)} hrs · Stops: {rt.intermediateStops?.map((s) => s.city).join(', ') || 'Direct'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'schedules' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="lg:col-span-5 glass-card rounded-3xl p-6 space-y-4">
                <h2 className="text-lg font-bold text-white">Create Journey Schedule</h2>
                <form onSubmit={handleAddSchedule} className="space-y-3">
                  <select required value={scheduleForm.busId} onChange={(e) => setScheduleForm({ ...scheduleForm, busId: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white">
                    <option value="">Select Bus</option>
                    {data.buses.map((b) => <option key={b._id} value={b._id}>{b.busName} ({b.busNumber})</option>)}
                  </select>
                  <select required value={scheduleForm.routeId} onChange={(e) => setScheduleForm({ ...scheduleForm, routeId: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white">
                    <option value="">Select Route</option>
                    {data.routes.map((r) => <option key={r._id} value={r._id}>{r.routeName}</option>)}
                  </select>
                  <div className="grid grid-cols-3 gap-2">
                    <input type="date" required value={scheduleForm.journeyDate} onChange={(e) => setScheduleForm({ ...scheduleForm, journeyDate: e.target.value })} className="rounded-xl border border-slate-700 bg-[#0B1220] px-2.5 py-2 text-xs text-white" />
                    <input type="time" required value={scheduleForm.departureTime} onChange={(e) => setScheduleForm({ ...scheduleForm, departureTime: e.target.value })} className="rounded-xl border border-slate-700 bg-[#0B1220] px-2.5 py-2 text-xs text-white" />
                    <input type="time" required value={scheduleForm.arrivalTime} onChange={(e) => setScheduleForm({ ...scheduleForm, arrivalTime: e.target.value })} className="rounded-xl border border-slate-700 bg-[#0B1220] px-2.5 py-2 text-xs text-white" />
                  </div>
                  <input type="number" min={50} required placeholder="Ticket Price (INR)" value={scheduleForm.basePrice} onChange={(e) => setScheduleForm({ ...scheduleForm, basePrice: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white" />
                  <button type="submit" disabled={!isApproved} className="btn-gradient w-full rounded-xl py-2.5 text-sm">Publish Schedule</button>
                </form>
              </div>
              <div className="lg:col-span-7 glass-card rounded-3xl p-6 space-y-3">
                <h2 className="text-lg font-bold text-white">Published Schedules</h2>
                {data.schedules.map((s) => (
                  <div key={s._id} className="rounded-2xl border border-slate-800 bg-[#0B1220] p-4 flex justify-between items-center gap-4">
                    <div>
                      <div className="font-bold text-white">{s.routeId?.originCity} → {s.routeId?.destinationCity}</div>
                      <div className="text-xs text-slate-400">{s.busId?.busName} · {s.journeyDate} ({s.departureTime} - {s.arrivalTime})</div>
                    </div>
                    <div className="text-right">
                      <div className="font-extrabold text-sky-400">₹{s.basePrice}</div>
                      <div className="text-xs text-emerald-400">{s.availableSeatsCount}/{s.totalSeats} seats open</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'reservations' && (
            <div className="glass-card rounded-3xl p-6 space-y-4">
              <h2 id="op-res-title" className="text-lg font-bold text-white">Passenger Reservations</h2>
              <div tabIndex={0} role="region" aria-labelledby="op-res-title" className="table-wrapper">
                <table className="rn-table rn-table-responsive">
                  <thead>
                    <tr>
                      <th>Ref</th>
                      <th>Customer</th>
                      <th>Journey</th>
                      <th>Seats</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.bookings.map((b) => (
                      <tr key={b._id}>
                        <th data-label="Ref" className="font-mono text-sky-300">{b.bookingReference}</th>
                        <td data-label="Customer" className="text-xs">{b.userId?.fullName}<div className="text-slate-400">{b.contactPhone}</div></td>
                        <td data-label="Journey" className="text-xs">{b.routeId?.originCity} → {b.routeId?.destinationCity}<div>{b.scheduleId?.journeyDate}</div></td>
                        <td data-label="Seats" className="font-semibold text-sky-300">{b.seats?.join(', ')}</td>
                        <td data-label="Amount" className="font-bold">₹{b.totalAmount}</td>
                        <td data-label="Status" className="text-xs uppercase">{b.bookingStatus}</td>
                        <td data-label="Action">
                          {b.bookingStatus === 'confirmed' && (
                            <button type="button" onClick={() => handleCancelReservation(b._id)} className="text-xs text-rose-400 hover:underline">
                              Cancel
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
