import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  FileText,
  Loader2,
  Ticket,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type {
  ComplaintItem,
  GovernmentService,
  ServiceToken,
  TrackedApplication,
} from '../lib/types';
import { useAuth } from '../context/AuthContext';

const ZONES = ['Zone 1', 'Zone 2', 'Zone 3', 'Zone 4', 'Zone 5', 'Zone 6', 'Zone 7', 'Zone 8'];
const COMPLAINT_CATEGORIES = [
  'Water Supply',
  'Roads & Traffic',
  'Healthcare',
  'Sanitation',
  'Street Lighting',
  'Public Services',
];

export function ServicesPage() {
  const { user } = useAuth();
  const [services, setServices] = useState<GovernmentService[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Track Application state
  const [trackCode, setTrackCode] = useState('CIV-2026-1001');
  const [trackedApp, setTrackedApp] = useState<TrackedApplication | null>(null);
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);

  // Authenticated user's own records
  const [myApps, setMyApps] = useState<TrackedApplication[]>([]);
  const [myComplaints, setMyComplaints] = useState<ComplaintItem[]>([]);

  // Token Modal
  const [tokenOpen, setTokenOpen] = useState(false);
  const [tokenDept, setTokenDept] = useState('Civil Registration');
  const [tokenService, setTokenService] = useState('Birth Certificate');
  const [tokenResult, setTokenResult] = useState<ServiceToken | null>(null);
  const [tokenSubmitting, setTokenSubmitting] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);

  // Complaint Modal
  const [complaintOpen, setComplaintOpen] = useState(false);
  const [cmpCategory, setCmpCategory] = useState('Water Supply');
  const [cmpZone, setCmpZone] = useState('Zone 1');
  const [cmpLocation, setCmpLocation] = useState('');
  const [cmpDescription, setCmpDescription] = useState('');
  const [cmpPriority, setCmpPriority] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  const [cmpSubmitting, setCmpSubmitting] = useState(false);
  const [cmpResult, setCmpResult] = useState<ComplaintItem | null>(null);
  const [cmpError, setCmpError] = useState<string | null>(null);

  // Service Application Modal
  const [selectedService, setSelectedService] = useState<GovernmentService | null>(null);
  const [appName, setAppName] = useState('');
  const [appEmail, setAppEmail] = useState('');
  const [appPhone, setAppPhone] = useState('');
  const [appAddress, setAppAddress] = useState('');
  const [appZone, setAppZone] = useState('Zone 1');
  const [appSubmitting, setAppSubmitting] = useState(false);
  const [appError, setAppError] = useState<string | null>(null);
  const [submittedApp, setSubmittedApp] = useState<TrackedApplication | null>(null);

  const loadServicesAndSample = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ services: GovernmentService[] }>('/api/services');
      setServices(data.services);
      const sample = await apiRequest<{ application: TrackedApplication }>('/api/applications/track/CIV-2026-1001');
      setTrackedApp(sample.application);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load public services.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadUserRecords = useCallback(async () => {
    if (!user) {
      setMyApps([]);
      setMyComplaints([]);
      return;
    }
    try {
      const [appsRes, cmpRes] = await Promise.all([
        apiRequest<{ applications: TrackedApplication[] }>('/api/applications/my'),
        apiRequest<{ complaints: ComplaintItem[] }>('/api/complaints'),
      ]);
      setMyApps(appsRes.applications);
      setMyComplaints(cmpRes.complaints);
    } catch {
      // handled silently if unauthenticated
    }
  }, [user]);

  useEffect(() => {
    loadServicesAndSample();
  }, [loadServicesAndSample]);

  useEffect(() => {
    loadUserRecords();
    if (user) {
      setAppName(user.name);
      setAppEmail(user.email);
      setAppPhone(user.phone || '');
      setAppZone(user.zone || 'Zone 1');
      setCmpZone(user.zone || 'Zone 1');
    }
  }, [user, loadUserRecords]);

  async function handleTrackSubmit(e: FormEvent) {
    e.preventDefault();
    const cleaned = trackCode.trim().toUpperCase();
    if (!cleaned) return;
    setTrackLoading(true);
    setTrackError(null);
    try {
      const data = await apiRequest<{ application: TrackedApplication }>(
        `/api/applications/track/${encodeURIComponent(cleaned)}`
      );
      setTrackedApp(data.application);
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : 'Application not found.');
    } finally {
      setTrackLoading(false);
    }
  }

  async function handleGenerateToken(e: FormEvent) {
    e.preventDefault();
    setTokenSubmitting(true);
    setTokenError(null);
    setTokenResult(null);
    try {
      const data = await apiRequest<{ token: ServiceToken }>('/api/tokens', {
        method: 'POST',
        body: JSON.stringify({ department: tokenDept, service_name: tokenService }),
      });
      setTokenResult(data.token);
    } catch (err) {
      setTokenError(err instanceof Error ? err.message : 'Unable to generate queue token.');
    } finally {
      setTokenSubmitting(false);
    }
  }

  async function handleFileComplaint(e: FormEvent) {
    e.preventDefault();
    setCmpSubmitting(true);
    setCmpError(null);
    setCmpResult(null);
    try {
      const data = await apiRequest<{ complaint: ComplaintItem }>('/api/complaints', {
        method: 'POST',
        body: JSON.stringify({
          category: cmpCategory,
          zone: cmpZone,
          location: cmpLocation.trim(),
          description: cmpDescription.trim(),
          priority: cmpPriority,
        }),
      });
      setCmpResult(data.complaint);
      setCmpLocation('');
      setCmpDescription('');
      await loadUserRecords();
    } catch (err) {
      setCmpError(err instanceof Error ? err.message : 'Unable to submit complaint.');
    } finally {
      setCmpSubmitting(false);
    }
  }

  async function handleApplyService(e: FormEvent) {
    e.preventDefault();
    if (!selectedService) return;
    setAppSubmitting(true);
    setAppError(null);
    setSubmittedApp(null);
    try {
      const data = await apiRequest<{ application: TrackedApplication }>('/api/applications', {
        method: 'POST',
        body: JSON.stringify({
          service_slug: selectedService.slug,
          applicant_name: appName.trim(),
          applicant_email: appEmail.trim(),
          phone: appPhone.trim(),
          address: appAddress.trim(),
          zone: appZone,
        }),
      });
      setSubmittedApp(data.application);
      setTrackedApp(data.application);
      setTrackCode(data.application.ref_code);
      setAppAddress('');
      await loadUserRecords();
    } catch (err) {
      setAppError(err instanceof Error ? err.message : 'Application submission failed.');
    } finally {
      setAppSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8">
        <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
          Public Services
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Zero-wait digital services with automated processing
        </p>
      </div>

      {/* Top 3 Action Cards */}
      <div className="mb-10 grid grid-cols-1 gap-6 md:grid-cols-3">
        <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-6 text-center shadow-xs">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-[#103F60]">
            <Ticket className="h-6 w-6" />
          </div>
          <h2 className="font-display text-lg font-bold text-slate-900">Generate Token</h2>
          <p className="mt-1 text-sm text-slate-600">Get your digital queue number instantly</p>
          <button
            type="button"
            onClick={() => {
              setTokenResult(null);
              setTokenError(null);
              setTokenOpen(true);
            }}
            className="mt-6 w-full rounded-lg bg-[#103F60] py-2.5 text-sm font-semibold text-white hover:bg-[#0A2A41] transition-colors"
          >
            Get Token Now
          </button>
        </div>

        <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-6 text-center shadow-xs">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h2 className="font-display text-lg font-bold text-slate-900">File Complaint</h2>
          <p className="mt-1 text-sm text-slate-600">Report issues and track resolution</p>
          <button
            type="button"
            onClick={() => {
              setCmpResult(null);
              setCmpError(null);
              setComplaintOpen(true);
            }}
            className="mt-6 w-full rounded-lg border border-slate-300 bg-white py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
          >
            File Now
          </button>
        </div>

        <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-6 text-center shadow-xs">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <Clock className="h-6 w-6" />
          </div>
          <h2 className="font-display text-lg font-bold text-slate-900">Track Application</h2>
          <p className="mt-1 text-sm text-slate-600">Check status of your submissions</p>
          <form onSubmit={handleTrackSubmit} className="mt-6 flex w-full gap-2">
            <input
              type="text"
              value={trackCode}
              onChange={(e) => setTrackCode(e.target.value)}
              placeholder="Application ID"
              aria-label="Application Tracking ID"
              className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#103F60] focus:outline-none focus:ring-2 focus:ring-[#103F60]/15"
            />
            <button
              type="submit"
              disabled={trackLoading}
              className="shrink-0 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
            >
              {trackLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Track'}
            </button>
          </form>
          {trackError && <p className="mt-2 text-xs font-medium text-red-600">{trackError}</p>}
        </div>
      </div>

      {error && (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Available Services */}
      <div className="mb-10">
        <h2 className="mb-5 font-display text-2xl font-bold text-slate-900">Available Services</h2>
        {loading ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-44 animate-pulse rounded-xl bg-white border border-slate-200" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {services.map((svc) => {
              const Icon = svc.slug === 'property-tax' ? CreditCard : FileText;
              return (
                <button
                  key={svc.id}
                  type="button"
                  onClick={() => {
                    setSubmittedApp(null);
                    setAppError(null);
                    setSelectedService(svc);
                  }}
                  className="group flex flex-col rounded-xl border border-slate-200 bg-white p-6 text-left shadow-xs transition-all hover:border-[#103F60]/40 hover:shadow-md"
                >
                  <div className="flex items-start gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[#103F60]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-display text-base font-bold text-slate-900 group-hover:text-[#103F60] transition-colors">
                        {svc.name}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                        {svc.description}
                      </p>
                    </div>
                  </div>
                  <div className="mt-auto flex items-center justify-between pt-5 text-xs font-semibold text-slate-700">
                    <span>
                      Est. Time: {svc.estimated_time}
                      {svc.fee_amount > 0 ? ` · Fee: ₹${svc.fee_amount}` : ' · Free'}
                    </span>
                    <ChevronRight className="h-4 w-4 text-slate-400 group-hover:translate-x-0.5 group-hover:text-[#103F60] transition-all" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Application Status Timeline */}
      {trackedApp && (
        <div className="mb-10 rounded-xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                Application Status — {trackedApp.service_name}
              </h2>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                Tracking ID: <span className="font-semibold text-slate-800">{trackedApp.ref_code}</span> · Desk: {trackedApp.assigned_officer} · {trackedApp.zone}
              </p>
            </div>
            <span className="rounded-md bg-[#103F60]/10 px-3 py-1 text-xs font-semibold text-[#103F60]">
              {trackedApp.status}
            </span>
          </div>

          <div className="space-y-5">
            {trackedApp.steps.map((step, idx) => {
              const isDone = step.state === 'Done';
              const isActive = step.state === 'Active';
              return (
                <div key={step.step} className="relative flex items-start justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <div className="relative flex flex-col items-center">
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-full ${
                          isDone
                            ? 'bg-emerald-500 text-white'
                            : isActive
                              ? 'bg-[#103F60] text-white'
                              : 'bg-slate-200 text-slate-500'
                        }`}
                      >
                        {isDone ? <CheckCircle2 className="h-5 w-5" /> : <Clock className="h-4 w-4" />}
                      </span>
                      {idx < trackedApp.steps.length - 1 && (
                        <span className="mt-1 h-7 w-0.5 bg-slate-200" />
                      )}
                    </div>
                    <div className="pt-1">
                      <p className="text-sm font-bold text-slate-900">{step.title}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{step.detail}</p>
                    </div>
                  </div>
                  {(isDone || isActive) && (
                    <span
                      className={`mt-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
                        isDone ? 'bg-[#103F60] text-white' : 'bg-slate-100 text-slate-800 border border-slate-200'
                      }`}
                    >
                      {step.state}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Authenticated Personal History */}
      {user && (myApps.length > 0 || myComplaints.length > 0) && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h3 className="mb-4 font-display text-lg font-bold text-slate-900">My Applications</h3>
            {myApps.length === 0 ? (
              <p className="text-sm text-slate-500">You have not submitted any applications yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {myApps.map((app) => (
                  <button
                    key={app.ref_code}
                    type="button"
                    onClick={() => {
                      setTrackCode(app.ref_code);
                      setTrackedApp(app);
                    }}
                    className="flex w-full items-center justify-between py-3 text-left hover:bg-slate-50 px-2 rounded-lg"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{app.service_name}</p>
                      <p className="text-xs text-slate-500 tabular-nums">{app.ref_code} · {app.submitted_at.slice(0, 10)}</p>
                    </div>
                    <span className="text-xs font-semibold text-[#103F60]">{app.status}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h3 className="mb-4 font-display text-lg font-bold text-slate-900">My Recent Complaints</h3>
            {myComplaints.length === 0 ? (
              <p className="text-sm text-slate-500">No complaints logged under your account.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {myComplaints.slice(0, 6).map((c) => (
                  <div key={c.id} className="flex items-start justify-between gap-3 py-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{c.category} — {c.zone}</p>
                      <p className="mt-0.5 text-xs text-slate-600 line-clamp-1">{c.description}</p>
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums">{c.ref_code}</p>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-slate-700">{c.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Generate Token Modal */}
      {tokenOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">Generate Digital Queue Token</h3>
              <button type="button" onClick={() => setTokenOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            {tokenError && <div className="mb-3 rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-700">{tokenError}</div>}
            {tokenResult ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-center">
                <p className="text-xs font-semibold text-emerald-700">Digital Token Issued</p>
                <p className="mt-2 font-mono text-4xl font-bold text-[#103F60] tabular-nums">{tokenResult.token_code}</p>
                <p className="mt-2 text-sm text-slate-700">
                  {tokenResult.service_name} · {tokenResult.counter_number}
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Estimated Wait: <span className="font-semibold">{tokenResult.estimated_wait_mins} minutes</span>
                </p>
                <button
                  type="button"
                  onClick={() => setTokenOpen(false)}
                  className="mt-4 w-full rounded-lg bg-[#103F60] py-2 text-sm font-semibold text-white"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleGenerateToken} className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Department</label>
                  <select
                    value={tokenDept}
                    onChange={(e) => setTokenDept(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="Civil Registration">Civil Registration</option>
                    <option value="Revenue">Revenue</option>
                    <option value="Water Resources">Water Resources</option>
                    <option value="Commerce & Trade">Commerce & Trade</option>
                    <option value="Food & Supplies">Food & Supplies</option>
                    <option value="Social Welfare">Social Welfare</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Service</label>
                  <select
                    value={tokenService}
                    onChange={(e) => setTokenService(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {services.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={tokenSubmitting}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#103F60] py-2.5 text-sm font-semibold text-white hover:bg-[#0A2A41] disabled:opacity-60"
                >
                  {tokenSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Issue Token
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* File Complaint Modal */}
      {complaintOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">File a Civic Complaint</h3>
              <button type="button" onClick={() => setComplaintOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            {cmpError && <div className="mb-3 rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-700">{cmpError}</div>}
            {cmpResult ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-center">
                <p className="text-xs font-semibold text-emerald-700">Complaint Registered</p>
                <p className="mt-2 font-mono text-2xl font-bold text-[#103F60]">{cmpResult.ref_code}</p>
                <p className="mt-2 text-xs text-slate-700">
                  {cmpResult.category} · {cmpResult.zone} · Priority: {cmpResult.priority}
                </p>
                <button
                  type="button"
                  onClick={() => setComplaintOpen(false)}
                  className="mt-4 w-full rounded-lg bg-[#103F60] py-2 text-sm font-semibold text-white"
                >
                  Close
                </button>
              </div>
            ) : (
              <form onSubmit={handleFileComplaint} className="space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Category</label>
                    <select value={cmpCategory} onChange={(e) => setCmpCategory(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                      {COMPLAINT_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Zone</label>
                    <select value={cmpZone} onChange={(e) => setCmpZone(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                      {ZONES.map((z) => (
                        <option key={z} value={z}>{z}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Location / Landmark</label>
                  <input
                    type="text"
                    required
                    value={cmpLocation}
                    onChange={(e) => setCmpLocation(e.target.value)}
                    placeholder="e.g., Sector 14 Main Road near Water Tank"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Priority</label>
                  <select value={cmpPriority} onChange={(e) => setCmpPriority(e.target.value as 'low' | 'medium' | 'high' | 'critical')} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Issue Description</label>
                  <textarea
                    rows={3}
                    required
                    minLength={8}
                    value={cmpDescription}
                    onChange={(e) => setCmpDescription(e.target.value)}
                    placeholder="Describe the issue clearly so civic crews can resolve it quickly."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={cmpSubmitting}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#103F60] py-2.5 text-sm font-semibold text-white hover:bg-[#0A2A41] disabled:opacity-60"
                >
                  {cmpSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Submit Complaint
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Service Application Modal */}
      {selectedService && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4" role="dialog" aria-modal="true">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">{selectedService.name}</h3>
                <p className="text-xs text-slate-500">
                  {selectedService.department} · Est. {selectedService.estimated_time} · {selectedService.fee_amount > 0 ? `Fee: ₹${selectedService.fee_amount}` : 'Free'}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedService(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            {submittedApp ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
                <h4 className="mt-3 font-display text-lg font-bold text-slate-900">Application Submitted</h4>
                <p className="mt-1 text-sm text-slate-600">Save this tracking reference code:</p>
                <p className="mt-2 font-mono text-2xl font-bold text-[#103F60]">{submittedApp.ref_code}</p>
                <button
                  type="button"
                  onClick={() => setSelectedService(null)}
                  className="mt-5 w-full rounded-lg bg-[#103F60] py-2 text-sm font-semibold text-white"
                >
                  View Status Timeline
                </button>
              </div>
            ) : (
              <>
                <div className="mb-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
                  <p className="font-bold text-slate-800">Required Documents Checklist</p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-600">
                    {selectedService.required_documents.map((doc) => (
                      <li key={doc}>{doc}</li>
                    ))}
                  </ul>
                  <p className="mt-2.5 font-bold text-slate-800">Eligibility</p>
                  <p className="mt-0.5 text-slate-600">{selectedService.eligibility_rules.summary}</p>
                </div>

                {appError && <div className="mb-3 rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-700">{appError}</div>}

                <form onSubmit={handleApplyService} className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Applicant Full Name</label>
                    <input type="text" required value={appName} onChange={(e) => setAppName(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">Email</label>
                      <input type="email" required value={appEmail} onChange={(e) => setAppEmail(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">Phone</label>
                      <input type="tel" required minLength={7} value={appPhone} onChange={(e) => setAppPhone(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-medium text-slate-700">Residential Address</label>
                      <input type="text" required minLength={5} value={appAddress} onChange={(e) => setAppAddress(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">Zone</label>
                      <select value={appZone} onChange={(e) => setAppZone(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                        {ZONES.map((z) => (
                          <option key={z} value={z}>{z}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={appSubmitting}
                    className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-[#103F60] py-2.5 text-sm font-semibold text-white hover:bg-[#0A2A41] disabled:opacity-60"
                  >
                    {appSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    Submit Application
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
