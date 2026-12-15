import { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bus,
  Car,
  CheckCircle2,
  CreditCard,
  Download,
  Percent,
  Shield,
  ShieldAlert,
  Tag,
  Users,
  XCircle,
} from 'lucide-react';
import api, { getUploadUrl } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { CategoryBreakdownChart, RevenueBarChart } from '../../components/AnalyticsCharts';
import ConfirmDialog from '../../components/ConfirmDialog';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview & Reports', icon: BarChart3 },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'drivers', label: 'Driver Approvals', icon: Car },
  { id: 'operators', label: 'Bus Operators', icon: Bus },
  { id: 'pricing', label: 'Vehicles & Pricing', icon: Tag },
  { id: 'rides', label: 'Rides & Buses', icon: Activity },
  { id: 'payments', label: 'Payments & Refunds', icon: CreditCard },
  { id: 'promos', label: 'Promotions', icon: Percent },
  { id: 'safety', label: 'Safety & Audit Logs', icon: ShieldAlert },
];

export default function AdminDashboard() {
  const { addToast } = useToast();
  const [tab, setTab] = useState('overview');
  const [overviewData, setOverviewData] = useState({ overview: {}, charts: { ridesByCategory: [], revenueTimeline: [] } });
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [drivers, setDrivers] = useState([]);
  const [operators, setOperators] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [pricingRules, setPricingRules] = useState([]);
  const [rides, setRides] = useState([]);
  const [busOverview, setBusOverview] = useState({ buses: [], schedules: [], reservations: [] });
  const [payments, setPayments] = useState([]);
  const [promotions, setPromotions] = useState([]);
  const [safetyData, setSafetyData] = useState({ complaints: [], auditLogs: [] });

  const [promoForm, setPromoForm] = useState({
    code: '',
    title: '',
    applicableTo: 'all',
    discountType: 'percentage',
    discountValue: 15,
    maxDiscountAmount: 150,
    minBookingValue: 100,
    validUntil: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  });
  const [confirmState, setConfirmState] = useState(null);

  const loadTab = async (activeTab) => {
    try {
      if (activeTab === 'overview') {
        const { data } = await api.get('/admin/dashboard');
        setOverviewData(data);
      } else if (activeTab === 'users') {
        const { data } = await api.get(`/admin/users?search=${encodeURIComponent(userSearch)}`);
        setUsers(data.users || []);
      } else if (activeTab === 'drivers') {
        const { data } = await api.get('/admin/drivers');
        setDrivers(data.drivers || []);
      } else if (activeTab === 'operators') {
        const { data } = await api.get('/admin/operators');
        setOperators(data.operators || []);
      } else if (activeTab === 'pricing') {
        const { data } = await api.get('/admin/vehicles');
        setVehicles(data.vehicles || []);
        setPricingRules(data.pricingRules || []);
      } else if (activeTab === 'rides') {
        const [rRes, bRes] = await Promise.all([api.get('/admin/rides'), api.get('/admin/buses')]);
        setRides(rRes.data.rides || []);
        setBusOverview(bRes.data);
      } else if (activeTab === 'payments') {
        const { data } = await api.get('/admin/payments');
        setPayments(data.payments || []);
      } else if (activeTab === 'promos') {
        const { data } = await api.get('/admin/promotions');
        setPromotions(data.promotions || []);
      } else if (activeTab === 'safety') {
        const { data } = await api.get('/admin/safety');
        setSafetyData({ complaints: data.complaints || [], auditLogs: data.auditLogs || [] });
      }
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  useEffect(() => {
    loadTab(tab);
  }, [tab]);

  const handleUserStatus = async (userId, nextStatus) => {
    try {
      const { data } = await api.put(`/admin/users/${userId}/status`, { status: nextStatus });
      addToast(data.message, 'success');
      loadTab('users');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleDriverAction = async (driverId, action) => {
    try {
      const { data } = await api.put(`/admin/drivers/${driverId}/${action}`, {
        reason: action === 'reject' ? 'Incomplete verification details' : 'Admin compliance action',
      });
      addToast(data.message, 'success');
      loadTab('drivers');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleOperatorAction = async (operatorId, approvalStatus) => {
    try {
      const { data } = await api.put(`/admin/operators/${operatorId}/status`, { approvalStatus });
      addToast(data.message, 'success');
      loadTab('operators');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleSavePricing = async (rule) => {
    try {
      await api.put(`/admin/pricing/${rule.vehicleCategory}`, rule);
      addToast(`Updated ${rule.vehicleCategory} pricing rule.`, 'success');
      loadTab('pricing');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleRefundPayment = async (paymentId) => {
    try {
      const { data } = await api.post(`/admin/payments/${paymentId}/refund`, {});
      addToast(data.message, 'success');
      loadTab('payments');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const downloadPaymentsCsv = () => {
    const header = 'TransactionId,Invoice,Type,Method,Amount,Status,Date\n';
    const rows = payments
      .map(
        (p) =>
          `${p.transactionId},${p.invoiceNumber},${p.bookingType},${p.method},${p.amount},${p.status},${new Date(
            p.createdAt
          ).toISOString()}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ridenow-payments-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreatePromo = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/promotions', promoForm);
      addToast('Promotion created!', 'success');
      setPromoForm({ ...promoForm, code: '', title: '' });
      loadTab('promos');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleTogglePromo = async (id) => {
    try {
      const { data } = await api.put(`/admin/promotions/${id}/toggle`);
      addToast(data.message, 'info');
      loadTab('promos');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleComplaintStatus = async (id, status) => {
    try {
      await api.put(`/admin/complaints/${id}`, { status, adminNotes: `Reviewed and marked ${status}` });
      addToast(`Complaint marked ${status}.`, 'success');
      loadTab('safety');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const ov = overviewData.overview || {};

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Sidebar Navigation */}
        <aside className="lg:col-span-3">
          <div className="glass-card sticky top-20 rounded-3xl p-4 space-y-2">
            <div className="flex items-center gap-2.5 px-3 py-2 border-b border-slate-800 pb-3 mb-2">
              <Shield className="h-5 w-5 text-sky-400" aria-hidden="true" />
              <div>
                <div className="text-sm font-extrabold text-white">Admin Command</div>
                <div className="text-[11px] text-slate-400">RideNow Operations</div>
              </div>
            </div>
            <nav aria-label="Admin sections" className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition ${
                      tab === item.id
                        ? 'bg-blue-600 text-white shadow'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Main Panel */}
        <main className="lg:col-span-9 space-y-6">
          {/* 1. OVERVIEW */}
          {tab === 'overview' && (
            <>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {[
                  { label: 'Registered Riders', val: ov.totalUsers ?? 0 },
                  { label: 'Pending Drivers', val: ov.pendingDrivers ?? 0, accent: 'text-amber-400' },
                  { label: 'Approved Drivers', val: ov.approvedDrivers ?? 0, accent: 'text-emerald-400' },
                  { label: 'Active / Total Rides', val: `${ov.activeRides ?? 0} / ${ov.totalRides ?? 0}` },
                  { label: 'Bus Operators', val: `${ov.totalOperators ?? 0} (${ov.pendingOperators ?? 0} pending)` },
                  { label: 'Total Buses', val: ov.totalBuses ?? 0 },
                  { label: 'Bus Reservations', val: ov.totalBusReservations ?? 0 },
                  { label: 'Verified Revenue', val: `₹${ov.totalRevenue ?? 0}`, accent: 'text-sky-400' },
                ].map((k) => (
                  <div key={k.label} className="glass-card rounded-2xl p-4">
                    <div className="text-[11px] text-slate-400">{k.label}</div>
                    <div className={`mt-1 text-xl font-extrabold ${k.accent || 'text-white'}`}>{k.val}</div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <div className="glass-card rounded-3xl p-6">
                  <h2 className="text-sm font-bold text-white mb-2">Daily Verified Revenue Trend</h2>
                  <RevenueBarChart data={overviewData.charts?.revenueTimeline || []} />
                </div>
                <div className="glass-card rounded-3xl p-6">
                  <h2 className="text-sm font-bold text-white mb-4">Local Rides by Vehicle Category</h2>
                  <CategoryBreakdownChart items={overviewData.charts?.ridesByCategory || []} />
                </div>
              </div>
            </>
          )}

          {/* 2. USERS */}
          {tab === 'users' && (
            <div className="glass-card rounded-3xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="admin-users-h" className="text-lg font-bold text-white">User Directory</h2>
                <div className="flex gap-2">
                  <input
                    type="search"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search name, email, mobile..."
                    aria-label="Search users"
                    className="rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2 text-xs text-white"
                  />
                  <button type="button" onClick={() => loadTab('users')} className="btn-gradient rounded-xl px-4 py-2 text-xs">
                    Search
                  </button>
                </div>
              </div>
              <div tabIndex={0} role="region" aria-labelledby="admin-users-h" className="table-wrapper">
                <table className="rn-table rn-table-responsive">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Contact</th>
                      <th>Role</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u._id}>
                        <th data-label="Name" className="font-semibold text-white">{u.fullName}</th>
                        <td data-label="Contact" className="text-xs">{u.email}<div className="text-slate-400">{u.mobile}</div></td>
                        <td data-label="Role" className="uppercase text-xs text-sky-300 font-semibold">{u.role}</td>
                        <td data-label="Status">
                          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            u.status === 'active' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                          }`}>{u.status}</span>
                        </td>
                        <td data-label="Action">
                          {u.role !== 'admin' && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({
                                  title: `${u.status === 'active' ? 'Suspend' : 'Reactivate'} User?`,
                                  message: `Change status of ${u.fullName} (${u.email})?`,
                                  danger: u.status === 'active',
                                  onConfirm: () => handleUserStatus(u._id, u.status === 'active' ? 'suspended' : 'active'),
                                })
                              }
                              className={`text-xs font-semibold hover:underline ${
                                u.status === 'active' ? 'text-rose-400' : 'text-emerald-400'
                              }`}
                            >
                              {u.status === 'active' ? 'Suspend' : 'Reactivate'}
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

          {/* 3. DRIVERS */}
          {tab === 'drivers' && (
            <div className="glass-card rounded-3xl p-6 space-y-4">
              <h2 id="admin-drv-h" className="text-lg font-bold text-white">Driver Onboarding &amp; Approvals</h2>
              <div tabIndex={0} role="region" aria-labelledby="admin-drv-h" className="table-wrapper">
                <table className="rn-table rn-table-responsive">
                  <thead>
                    <tr>
                      <th>Driver</th>
                      <th>Licence</th>
                      <th>Vehicle</th>
                      <th>Status</th>
                      <th>Review Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {drivers.map((d) => (
                      <tr key={d._id}>
                        <th data-label="Driver" className="text-xs">
                          <div className="font-bold text-white">{d.userId?.fullName}</div>
                          <div className="text-slate-400">{d.userId?.email} · {d.userId?.mobile}</div>
                        </th>
                        <td data-label="Licence" className="text-xs">
                          <div className="font-mono text-sky-300">{d.licenceNumber}</div>
                          {d.licenceDocumentUrl && (
                            <a href={getUploadUrl(d.licenceDocumentUrl)} target="_blank" rel="noreferrer" className="text-[11px] text-slate-400 underline">
                              View Document
                            </a>
                          )}
                        </td>
                        <td data-label="Vehicle" className="text-xs">
                          {d.vehicle ? `${d.vehicle.category.toUpperCase()} · ${d.vehicle.model} (${d.vehicle.registrationNumber})` : '—'}
                        </td>
                        <td data-label="Status">
                          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                            d.approvalStatus === 'approved'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : d.approvalStatus === 'pending'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}>{d.approvalStatus}</span>
                        </td>
                        <td data-label="Actions" className="space-x-2 whitespace-nowrap">
                          {d.approvalStatus !== 'approved' && (
                            <button type="button" onClick={() => handleDriverAction(d._id, 'approve')} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Approve
                            </button>
                          )}
                          {d.approvalStatus === 'pending' && (
                            <button type="button" onClick={() => handleDriverAction(d._id, 'reject')} className="inline-flex items-center gap-1 rounded-lg bg-rose-600/80 px-2.5 py-1 text-xs font-semibold text-white">
                              <XCircle className="h-3.5 w-3.5" aria-hidden="true" /> Reject
                            </button>
                          )}
                          {d.approvalStatus === 'approved' && (
                            <button type="button" onClick={() => handleDriverAction(d._id, 'suspend')} className="text-xs text-rose-400 hover:underline">
                              Suspend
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

          {/* 4. OPERATORS */}
          {tab === 'operators' && (
            <div className="glass-card rounded-3xl p-6 space-y-4">
              <h2 id="admin-op-h" className="text-lg font-bold text-white">Bus Operator Approvals</h2>
              <div tabIndex={0} role="region" aria-labelledby="admin-op-h" className="table-wrapper">
                <table className="rn-table rn-table-responsive">
                  <thead>
                    <tr>
                      <th>Operator</th>
                      <th>Business ID</th>
                      <th>Contact</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {operators.map((op) => (
                      <tr key={op._id}>
                        <th data-label="Operator" className="text-white">{op.operatorName}</th>
                        <td data-label="Permit" className="font-mono text-xs text-sky-300">{op.businessIdNumber}</td>
                        <td data-label="Contact" className="text-xs">{op.contactPerson}<div className="text-slate-400">{op.email} · {op.phone}</div></td>
                        <td data-label="Status" className="uppercase text-xs font-semibold">{op.approvalStatus}</td>
                        <td data-label="Actions" className="space-x-2">
                          {op.approvalStatus !== 'approved' && (
                            <button type="button" onClick={() => handleOperatorAction(op._id, 'approved')} className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white">
                              Approve
                            </button>
                          )}
                          {op.approvalStatus === 'pending' && (
                            <button type="button" onClick={() => handleOperatorAction(op._id, 'rejected')} className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white">
                              Reject
                            </button>
                          )}
                          {op.approvalStatus === 'approved' && (
                            <button type="button" onClick={() => handleOperatorAction(op._id, 'suspended')} className="text-xs text-rose-400 hover:underline">
                              Suspend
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

          {/* 5. PRICING RULES & VEHICLES */}
          {tab === 'pricing' && (
            <div className="space-y-6">
              <div className="glass-card rounded-3xl p-6 space-y-4">
                <h2 className="text-lg font-bold text-white">Dynamic Fare Pricing Rules</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {pricingRules.map((rule, idx) => (
                    <div key={rule.vehicleCategory} className="rounded-2xl border border-slate-800 bg-[#0B1220] p-4 space-y-3">
                      <div className="text-sm font-bold uppercase text-sky-300">{rule.displayName} ({rule.vehicleCategory})</div>
                      <div className="space-y-2 text-xs">
                        <label className="block">
                          Base Fare (₹)
                          <input
                            type="number"
                            value={rule.baseFare}
                            onChange={(e) => {
                              const next = [...pricingRules];
                              next[idx] = { ...rule, baseFare: Number(e.target.value) };
                              setPricingRules(next);
                            }}
                            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-white"
                          />
                        </label>
                        <label className="block">
                          Per KM Rate (₹)
                          <input
                            type="number"
                            value={rule.perKmRate}
                            onChange={(e) => {
                              const next = [...pricingRules];
                              next[idx] = { ...rule, perKmRate: Number(e.target.value) };
                              setPricingRules(next);
                            }}
                            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-white"
                          />
                        </label>
                        <label className="block">
                          Surge Multiplier (1.0 - 3.0)
                          <input
                            type="number"
                            step="0.1"
                            min={1}
                            max={3}
                            value={rule.surgeMultiplier}
                            onChange={(e) => {
                              const next = [...pricingRules];
                              next[idx] = { ...rule, surgeMultiplier: Number(e.target.value) };
                              setPricingRules(next);
                            }}
                            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-white"
                          />
                        </label>
                      </div>
                      <button type="button" onClick={() => handleSavePricing(rule)} className="btn-gradient w-full rounded-xl py-2 text-xs">
                        Save {rule.vehicleCategory.toUpperCase()} Pricing
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="glass-card rounded-3xl p-6 space-y-3">
                <h2 className="text-lg font-bold text-white">Registered Fleet Vehicles ({vehicles.length})</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {vehicles.map((v) => (
                    <div key={v._id} className="rounded-xl border border-slate-800 bg-[#0B1220] p-3 flex justify-between">
                      <div>
                        <div className="font-bold text-white">{v.model} ({v.registrationNumber})</div>
                        <div className="text-slate-400">Driver: {v.driverId?.userId?.fullName || '—'} · Cap: {v.capacity}</div>
                      </div>
                      <span className="uppercase font-semibold text-sky-400">{v.category}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 6. RIDES & BUSES MONITOR */}
          {tab === 'rides' && (
            <div className="space-y-6">
              <div className="glass-card rounded-3xl p-6 space-y-4">
                <h2 id="admin-rides-h" className="text-lg font-bold text-white">Live &amp; Recent Rides ({rides.length})</h2>
                <div tabIndex={0} role="region" aria-labelledby="admin-rides-h" className="table-wrapper">
                  <table className="rn-table rn-table-responsive">
                    <thead>
                      <tr>
                        <th>Code</th>
                        <th>Rider</th>
                        <th>Driver</th>
                        <th>Fare</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rides.map((r) => (
                        <tr key={r._id}>
                          <th data-label="Code" className="font-mono text-sky-300">{r.bookingCode}</th>
                          <td data-label="Rider" className="text-xs">{r.riderId?.fullName}</td>
                          <td data-label="Driver" className="text-xs">{r.driverId?.userId?.fullName || 'Searching'}</td>
                          <td data-label="Fare" className="font-bold">₹{r.fareBreakdown?.totalFare}</td>
                          <td data-label="Status" className="text-xs uppercase">{r.status.replace(/_/g, ' ')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="glass-card rounded-3xl p-6 space-y-3">
                <h2 className="text-lg font-bold text-white">Bus Schedules ({busOverview.schedules?.length || 0}) &amp; Reservations ({busOverview.reservations?.length || 0})</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {(busOverview.schedules || []).slice(0, 8).map((s) => (
                    <div key={s._id} className="rounded-xl border border-slate-800 bg-[#0B1220] p-3">
                      <div className="font-bold text-white">{s.routeId?.originCity} → {s.routeId?.destinationCity}</div>
                      <div className="text-slate-400">{s.busId?.busName} ({s.operatorId?.operatorName}) · {s.journeyDate} {s.departureTime}</div>
                      <div className="text-sky-300 mt-1">₹{s.basePrice} · {s.availableSeatsCount}/{s.totalSeats} seats open</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 7. PAYMENTS */}
          {tab === 'payments' && (
            <div className="glass-card rounded-3xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="admin-pay-h" className="text-lg font-bold text-white">Payment Transactions &amp; Refunds</h2>
                <button type="button" onClick={downloadPaymentsCsv} className="btn-gradient inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs">
                  <Download className="h-4 w-4" aria-hidden="true" /> Export CSV
                </button>
              </div>
              <div tabIndex={0} role="region" aria-labelledby="admin-pay-h" className="table-wrapper">
                <table className="rn-table rn-table-responsive">
                  <thead>
                    <tr>
                      <th>Txn ID</th>
                      <th>User</th>
                      <th>Type / Method</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((p) => (
                      <tr key={p._id}>
                        <th data-label="Txn ID" className="font-mono text-xs text-sky-300">{p.transactionId}</th>
                        <td data-label="User" className="text-xs">{p.userId?.fullName}</td>
                        <td data-label="Method" className="text-xs uppercase">{p.bookingType} · {p.method}</td>
                        <td data-label="Amount" className="font-bold">₹{p.amount}</td>
                        <td data-label="Status" className="text-xs uppercase">{p.status}</td>
                        <td data-label="Action">
                          {p.status === 'successful' && (
                            <button type="button" onClick={() => handleRefundPayment(p._id)} className="text-xs text-amber-300 hover:underline">
                              Issue Refund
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

          {/* 8. PROMOTIONS */}
          {tab === 'promos' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="lg:col-span-5 glass-card rounded-3xl p-6 space-y-4">
                <h2 className="text-lg font-bold text-white">Create Promotion Code</h2>
                <form onSubmit={handleCreatePromo} className="space-y-3">
                  <input required placeholder="Code (e.g. SAVE50)" value={promoForm.code} onChange={(e) => setPromoForm({ ...promoForm, code: e.target.value.toUpperCase() })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2 text-sm text-white uppercase" />
                  <input required placeholder="Campaign Title" value={promoForm.title} onChange={(e) => setPromoForm({ ...promoForm, title: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2 text-sm text-white" />
                  <div className="grid grid-cols-2 gap-2">
                    <select value={promoForm.applicableTo} onChange={(e) => setPromoForm({ ...promoForm, applicableTo: e.target.value })} className="rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-xs text-white">
                      <option value="all">All Bookings</option>
                      <option value="ride">Rides Only</option>
                      <option value="bus">Buses Only</option>
                    </select>
                    <select value={promoForm.discountType} onChange={(e) => setPromoForm({ ...promoForm, discountType: e.target.value })} className="rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-xs text-white">
                      <option value="percentage">Percentage (%)</option>
                      <option value="fixed">Fixed (₹)</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input type="number" required placeholder="Discount Value" value={promoForm.discountValue} onChange={(e) => setPromoForm({ ...promoForm, discountValue: Number(e.target.value) })} className="rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-xs text-white" />
                    <input type="number" required placeholder="Min Booking ₹" value={promoForm.minBookingValue} onChange={(e) => setPromoForm({ ...promoForm, minBookingValue: Number(e.target.value) })} className="rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-xs text-white" />
                  </div>
                  <input type="date" required value={promoForm.validUntil} onChange={(e) => setPromoForm({ ...promoForm, validUntil: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2 text-xs text-white" />
                  <button type="submit" className="btn-gradient w-full rounded-xl py-2.5 text-sm">Launch Promotion</button>
                </form>
              </div>
              <div className="lg:col-span-7 glass-card rounded-3xl p-6 space-y-3">
                <h2 className="text-lg font-bold text-white">Active &amp; Past Coupons</h2>
                {promotions.map((p) => (
                  <div key={p._id} className="rounded-2xl border border-slate-800 bg-[#0B1220] p-4 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-mono font-bold text-sky-300">{p.code} <span className="text-xs font-sans text-white">· {p.title}</span></div>
                      <div className="text-xs text-slate-400">
                        {p.discountType === 'percentage' ? `${p.discountValue}% off` : `₹${p.discountValue} off`} · Min ₹{p.minBookingValue} · Used {p.usedCount}/{p.usageLimit}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleTogglePromo(p._id)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                        p.isActive ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {p.isActive ? 'Enabled' : 'Disabled'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 9. SAFETY & AUDIT LOGS */}
          {tab === 'safety' && (
            <div className="space-y-6">
              <div className="glass-card rounded-3xl p-6 space-y-3">
                <h2 className="text-lg font-bold text-white">Reported Complaints &amp; Safety Incidents</h2>
                {safetyData.complaints.map((c) => (
                  <div key={c._id} className="rounded-2xl border border-slate-800 bg-[#0B1220] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-bold text-white">{c.subject} <span className="uppercase text-amber-300">({c.severity})</span></div>
                      <div className="text-slate-400">By {c.reporterId?.fullName} ({c.reporterId?.email}) · {c.description}</div>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button type="button" onClick={() => handleComplaintStatus(c._id, 'investigating')} className="rounded-lg border border-sky-400/30 px-2.5 py-1 text-sky-300">
                        Investigate
                      </button>
                      <button type="button" onClick={() => handleComplaintStatus(c._id, 'resolved')} className="rounded-lg bg-emerald-600 px-2.5 py-1 text-white font-semibold">
                        Resolve
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="glass-card rounded-3xl p-6 space-y-3">
                <h2 className="text-lg font-bold text-white">Administrative Audit Trail</h2>
                <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
                  {safetyData.auditLogs.length === 0 ? (
                    <p className="text-slate-400">No administrative actions logged yet.</p>
                  ) : (
                    safetyData.auditLogs.map((log) => (
                      <div key={log._id} className="rounded-xl border border-slate-800 bg-[#0B1220] p-3 flex justify-between gap-3">
                        <div>
                          <span className="font-mono font-bold text-sky-400 mr-2">{log.action}</span>
                          <span className="text-slate-200">{log.summary}</span>
                        </div>
                        <span className="text-slate-500 shrink-0">{new Date(log.createdAt).toLocaleString()}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {confirmState && (
        <ConfirmDialog
          open={Boolean(confirmState)}
          title={confirmState.title}
          message={confirmState.message}
          danger={confirmState.danger}
          onConfirm={confirmState.onConfirm}
          onClose={() => setConfirmState(null)}
        />
      )}
    </div>
  );
}
