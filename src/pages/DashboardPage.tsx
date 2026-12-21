import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ExternalLink,
  FileCheck2,
  Filter,
  Loader2,
  MapPin,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../lib/api';
import type {
  BudgetPoint,
  ProjectAlert,
  ProjectItem,
  ProjectMilestone,
  ProofDocument,
} from '../lib/types';
import { useAuth } from '../context/AuthContext';
import { ProjectMap } from '../components/ProjectMap';

const STATUS_OPTIONS = ['All Status', 'On Track', 'Delayed', 'Critical', 'Completed'];

function statusBadgeStyle(status: string): string {
  switch (status) {
    case 'On Track':
    case 'Completed':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Delayed':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'Critical':
      return 'bg-red-50 text-red-700 border-red-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

function alertCardStyle(severity: ProjectAlert['severity']): string {
  switch (severity) {
    case 'critical':
      return 'border-red-200 bg-red-50/70';
    case 'high':
      return 'border-amber-200 bg-amber-50/80';
    default:
      return 'border-yellow-200 bg-yellow-50/70';
  }
}

export function DashboardPage() {
  const { user } = useAuth();
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [alerts, setAlerts] = useState<ProjectAlert[]>([]);
  const [budgetTrend, setBudgetTrend] = useState<BudgetPoint[]>([]);

  const [selectedDept, setSelectedDept] = useState('All Departments');
  const [selectedStatus, setSelectedStatus] = useState('All Status');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showAllAlerts, setShowAllAlerts] = useState(false);

  // Project Detail Drawer state
  const [activeProject, setActiveProject] = useState<ProjectItem | null>(null);
  const [milestones, setMilestones] = useState<ProjectMilestone[]>([]);
  const [proofs, setProofs] = useState<ProofDocument[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);

  // Staff update state
  const [editStatus, setEditStatus] = useState<ProjectItem['status']>('On Track');
  const [editProgress, setEditProgress] = useState(0);
  const [savingUpdate, setSavingUpdate] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);

  // Upload Proof Modal state
  const [proofModalOpen, setProofModalOpen] = useState(false);
  const [proofProjectId, setProofProjectId] = useState<number>(0);
  const [proofTitle, setProofTitle] = useState('');
  const [proofNote, setProofNote] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [proofFeedback, setProofFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadProjects = useCallback(async (dept: string, status: string) => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (dept !== 'All Departments') qs.set('department', dept);
      if (status !== 'All Status') qs.set('status', status);
      const data = await apiRequest<{
        projects: ProjectItem[];
        departments: string[];
        alerts: ProjectAlert[];
        budgetTrend: BudgetPoint[];
      }>(`/api/projects?${qs.toString()}`);

      setProjects(data.projects);
      setDepartments(data.departments);
      setAlerts(data.alerts);
      setBudgetTrend(data.budgetTrend);
      if (data.projects.length > 0 && proofProjectId === 0) {
        setProofProjectId(data.projects[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, [proofProjectId]);

  useEffect(() => {
    loadProjects('All Departments', 'All Status');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function openProjectDetail(projectId: number) {
    setDetailLoading(true);
    setUpdateMsg(null);
    try {
      const data = await apiRequest<{
        project: ProjectItem;
        milestones: ProjectMilestone[];
        proofs: ProofDocument[];
      }>(`/api/projects/${projectId}`);
      setActiveProject(data.project);
      setEditStatus(data.project.status);
      setEditProgress(data.project.progress_pct);
      setMilestones(data.milestones);
      setProofs(data.proofs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load project details.');
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleSaveProjectUpdate(e: FormEvent) {
    e.preventDefault();
    if (!activeProject) return;
    setSavingUpdate(true);
    setUpdateMsg(null);
    try {
      await apiRequest(`/api/projects/${activeProject.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: editStatus,
          progress_pct: editProgress,
        }),
      });
      setUpdateMsg('Project progress updated successfully.');
      await loadProjects(selectedDept, selectedStatus);
      await openProjectDetail(activeProject.id);
    } catch (err) {
      setUpdateMsg(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSavingUpdate(false);
    }
  }

  function handleApplyFilters(e: FormEvent) {
    e.preventDefault();
    loadProjects(selectedDept, selectedStatus);
  }

  function handleResetFilters() {
    setSelectedDept('All Departments');
    setSelectedStatus('All Status');
    loadProjects('All Departments', 'All Status');
  }

  function openUploadProofModal(targetProjectId?: number) {
    setProofFeedback(null);
    setProofTitle('');
    setProofNote('');
    setProofFile(null);
    if (targetProjectId) {
      setProofProjectId(targetProjectId);
    } else if (projects.length > 0) {
      setProofProjectId(projects[0].id);
    }
    setProofModalOpen(true);
  }

  async function handleProofSubmit(e: FormEvent) {
    e.preventDefault();
    if (!proofProjectId || !proofFile) {
      setProofFeedback({ type: 'err', text: 'Please select a project and attach a valid proof file.' });
      return;
    }
    setUploadingProof(true);
    setProofFeedback(null);
    try {
      const formData = new FormData();
      formData.append('title', proofTitle.trim() || proofFile.name);
      formData.append('note', proofNote.trim());
      formData.append('file', proofFile);

      await apiRequest(`/api/projects/${proofProjectId}/proofs`, {
        method: 'POST',
        body: formData,
      });

      setProofFeedback({ type: 'ok', text: 'Verification proof document uploaded successfully.' });
      await loadProjects(selectedDept, selectedStatus);
      if (activeProject && activeProject.id === proofProjectId) {
        await openProjectDetail(proofProjectId);
      }
      setTimeout(() => {
        setProofModalOpen(false);
      }, 900);
    } catch (err) {
      setProofFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Upload failed. Please try again.',
      });
    } finally {
      setUploadingProof(false);
    }
  }

  const isStaff = user?.role === 'admin' || user?.role === 'officer';

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6">
        <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
          Transparency Dashboard
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Real-time tracking of government projects and budget utilization
        </p>
      </div>

      {/* Filters Bar */}
      <form
        onSubmit={handleApplyFilters}
        className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-12">
          <div className="md:col-span-5">
            <label htmlFor="dept-filter" className="mb-1.5 block text-xs font-semibold text-slate-700">
              Department
            </label>
            <select
              id="dept-filter"
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#103F60] focus:outline-none focus:ring-2 focus:ring-[#103F60]/15"
            >
              <option value="All Departments">All Departments</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4">
            <label htmlFor="status-filter" className="mb-1.5 block text-xs font-semibold text-slate-700">
              Status
            </label>
            <select
              id="status-filter"
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#103F60] focus:outline-none focus:ring-2 focus:ring-[#103F60]/15"
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 md:col-span-3">
            <button
              type="submit"
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Filter className="h-4 w-4 text-[#103F60]" />
              Apply Filters
            </button>
            {(selectedDept !== 'All Departments' || selectedStatus !== 'All Status') && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="rounded-lg px-3 py-2 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </form>

      {error && (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Map + AI Alerts */}
      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-8">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-[#103F60]" />
              <h2 className="font-display text-lg font-bold text-slate-900">Project Locations</h2>
            </div>
            <span className="text-xs font-medium text-slate-500 tabular-nums">
              {projects.length} {projects.length === 1 ? 'project' : 'projects'}
            </span>
          </div>
          <ProjectMap
            pins={projects}
            heightClass="h-[390px]"
            onSelectProject={openProjectDetail}
          />
        </div>

        <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-4">
          <div className="mb-4 flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-amber-600" />
            <h2 className="font-display text-lg font-bold text-slate-900">AI Alerts</h2>
          </div>

          <div className="flex-1 space-y-3">
            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-20 animate-pulse rounded-lg bg-slate-100" />
                ))}
              </div>
            ) : alerts.length === 0 ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                All filtered projects are operating within target schedule and budget variance thresholds.
              </div>
            ) : (
              alerts.slice(0, 3).map((alert) => (
                <button
                  key={alert.id}
                  type="button"
                  onClick={() => openProjectDetail(alert.projectId)}
                  className={`w-full rounded-lg border p-3.5 text-left transition-colors hover:brightness-[0.98] ${alertCardStyle(alert.severity)}`}
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{alert.title}</p>
                      <p className="mt-1 text-xs capitalize text-slate-600">
                        Severity: <span className="font-semibold">{alert.severity}</span>
                      </p>
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowAllAlerts(true)}
            className="mt-4 w-full rounded-lg border border-slate-200 bg-white py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
          >
            View All Alerts ({alerts.length})
          </button>
        </div>
      </div>

      {/* Charts Row */}
      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-[#103F60]" />
            <h2 className="font-display text-lg font-bold text-slate-900">Budget vs Actual Spending</h2>
          </div>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={budgetTrend} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    borderColor: '#e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="allocated" name="Allocated (Cr)" fill="#103F60" radius={[4, 4, 0, 0]} />
                <Bar dataKey="spent" name="Spent (Cr)" fill="#10B981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="mb-4 font-display text-lg font-bold text-slate-900">Monthly Spending Trend</h2>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={budgetTrend} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    borderColor: '#e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line
                  type="monotone"
                  dataKey="spent"
                  name="Spending (Cr)"
                  stroke="#103F60"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#ffffff', stroke: '#103F60', strokeWidth: 2 }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Project Details List */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-slate-900">Project Details</h2>
          <button
            type="button"
            onClick={() => openUploadProofModal()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
          >
            <Upload className="h-4 w-4 text-[#103F60]" />
            Upload Proof
          </button>
        </div>

        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-28 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : projects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
            No projects match your current filters. Try selecting All Departments or All Status.
          </div>
        ) : (
          <div className="space-y-4">
            {projects.map((p) => (
              <div
                key={p.id}
                onClick={() => openProjectDetail(p.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') openProjectDetail(p.id);
                }}
                className="cursor-pointer rounded-xl border border-slate-200 p-5 transition-colors hover:border-[#103F60]/40 hover:bg-slate-50/60"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900">{p.name}</h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {p.department} · {p.zone} · {p.proof_count} proof {p.proof_count === 1 ? 'document' : 'documents'}
                    </p>
                  </div>
                  <span
                    className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${statusBadgeStyle(p.status)}`}
                  >
                    {p.status}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <div>
                    <p className="text-xs text-slate-500">Budget</p>
                    <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                      ₹{p.budget_m.toFixed(1)}M
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Spent</p>
                    <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                      ₹{p.spent_m.toFixed(1)}M
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Progress</p>
                    <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                      {p.progress_pct}%
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Expected End</p>
                    <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                      {p.expected_end}
                    </p>
                  </div>
                </div>

                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-[#103F60] transition-all"
                    style={{ width: `${Math.min(100, Math.max(0, p.progress_pct))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* All Alerts Modal */}
      {showAllAlerts && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">All Live Project Alerts</h3>
              <button
                type="button"
                onClick={() => setShowAllAlerts(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="max-h-[60vh] space-y-3 overflow-y-auto pr-1">
              {alerts.length === 0 ? (
                <p className="text-sm text-slate-600">No active alerts for the current filter selection.</p>
              ) : (
                alerts.map((alert) => (
                  <div key={alert.id} className={`rounded-lg border p-3.5 ${alertCardStyle(alert.severity)}`}>
                    <p className="text-sm font-semibold text-slate-900">{alert.title}</p>
                    <p className="mt-1 text-xs text-slate-700">{alert.message}</p>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-xs font-semibold capitalize text-slate-700">
                        Severity: {alert.severity}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setShowAllAlerts(false);
                          openProjectDetail(alert.projectId);
                        }}
                        className="text-xs font-semibold text-[#103F60] hover:underline"
                      >
                        Inspect Project
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Project Detail Drawer */}
      {(activeProject || detailLoading) && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/45" role="dialog" aria-modal="true">
          <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {detailLoading ? 'Loading project...' : activeProject?.name}
              </h3>
              <button
                type="button"
                onClick={() => setActiveProject(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {detailLoading ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="h-6 w-6 animate-spin text-[#103F60]" />
                </div>
              ) : activeProject ? (
                <>
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span>{activeProject.department}</span>
                      <span>·</span>
                      <span>{activeProject.zone}</span>
                      <span>·</span>
                      <span className="font-semibold text-slate-800">{activeProject.status}</span>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-slate-700">{activeProject.summary}</p>
                    <p className="mt-2 text-xs text-slate-500">
                      Contractor: <span className="font-medium text-slate-800">{activeProject.contractor}</span>
                    </p>
                  </div>

                  {isStaff && (
                    <form onSubmit={handleSaveProjectUpdate} className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                      <h4 className="text-xs font-bold text-[#103F60]">Staff Status Update</h4>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-600">Status</label>
                          <select
                            value={editStatus}
                            onChange={(e) => setEditStatus(e.target.value as ProjectItem['status'])}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                          >
                            <option value="On Track">On Track</option>
                            <option value="Delayed">Delayed</option>
                            <option value="Critical">Critical</option>
                            <option value="Completed">Completed</option>
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-600">Progress %</label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={editProgress}
                            onChange={(e) => setEditProgress(Number(e.target.value))}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm tabular-nums"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={savingUpdate}
                        className="rounded-lg bg-[#103F60] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0A2A41] disabled:opacity-60"
                      >
                        {savingUpdate ? 'Saving...' : 'Save Progress Update'}
                      </button>
                      {updateMsg && <p className="text-xs font-medium text-emerald-700">{updateMsg}</p>}
                    </form>
                  )}

                  <div>
                    <h4 className="mb-3 font-display text-sm font-bold text-slate-900">Milestones</h4>
                    <div className="space-y-2.5">
                      {milestones.map((m) => (
                        <div key={m.id} className="rounded-lg border border-slate-200 p-3">
                          <div className="flex items-center justify-between text-sm">
                            <span className="font-medium text-slate-800">{m.milestone_name}</span>
                            <span className="text-xs font-semibold text-slate-600 tabular-nums">
                              {m.completion_pct}% · {m.status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="mb-3 flex items-center justify-between">
                      <h4 className="font-display text-sm font-bold text-slate-900">
                        Uploaded Verification Proofs ({proofs.length})
                      </h4>
                      <button
                        type="button"
                        onClick={() => openUploadProofModal(activeProject.id)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#103F60] hover:underline"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        Add Proof
                      </button>
                    </div>

                    {proofs.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">
                        No verification documents uploaded yet for this project.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {proofs.map((proof) => (
                          <div key={proof.id} className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 p-3">
                            <div className="flex items-start gap-2.5">
                              <FileCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                              <div>
                                <p className="text-sm font-semibold text-slate-900">{proof.title}</p>
                                {proof.note && <p className="mt-0.5 text-xs text-slate-600">{proof.note}</p>}
                                <p className="mt-1 text-xs text-slate-500">
                                  {proof.uploaded_by} · {(proof.size_bytes / 1024).toFixed(1)} KB
                                </p>
                              </div>
                            </div>
                            <a
                              href={proof.fileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#103F60] hover:underline whitespace-nowrap"
                            >
                              Open
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* Upload Proof Modal */}
      {proofModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">Upload Verification Proof</h3>
              <button
                type="button"
                onClick={() => setProofModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {proofFeedback && (
              <div
                className={`mb-4 rounded-lg border px-3.5 py-2.5 text-sm ${
                  proofFeedback.type === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                {proofFeedback.text}
              </div>
            )}

            <form onSubmit={handleProofSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Project</label>
                <select
                  value={proofProjectId}
                  onChange={(e) => setProofProjectId(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  required
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Document Title</label>
                <input
                  type="text"
                  required
                  value={proofTitle}
                  onChange={(e) => setProofTitle(e.target.value)}
                  placeholder="e.g., Site inspection photo - Phase 2"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Notes (optional)</label>
                <textarea
                  rows={2}
                  value={proofNote}
                  onChange={(e) => setProofNote(e.target.value)}
                  placeholder="Describe observation or verification milestone"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Attachment (PDF, JPG, PNG, WEBP · max 5MB)
                </label>
                <input
                  type="file"
                  required
                  accept=".pdf,.jpg,.jpeg,.png,.webp"
                  onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-[#103F60] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-white"
                />
              </div>

              <button
                type="submit"
                disabled={uploadingProof}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#103F60] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0A2A41] disabled:opacity-60"
              >
                {uploadingProof && <Loader2 className="h-4 w-4 animate-spin" />}
                Submit Proof Document
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
