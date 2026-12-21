import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Database,
  Download,
  Lightbulb,
  Loader2,
  MapPin,
  RefreshCw,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../lib/api';
import type { IntelligencePayload } from '../lib/types';

const PIE_COLORS = ['#0B2B42', '#10B981', '#EA580C', '#0EA5E9', '#64748B', '#F59E0B'];

function severityBadge(severity: string): string {
  switch (severity) {
    case 'CRITICAL':
      return 'bg-red-100 text-red-700';
    case 'HIGH':
      return 'bg-red-50 text-red-600';
    case 'MEDIUM':
      return 'bg-amber-50 text-amber-700';
    default:
      return 'bg-emerald-50 text-emerald-700';
  }
}

function zoneTileStyle(riskLevel: string): string {
  switch (riskLevel) {
    case 'Critical':
      return 'border-red-200 bg-red-50/90 text-red-900';
    case 'High':
      return 'border-amber-200 bg-amber-50/90 text-amber-900';
    case 'Medium':
      return 'border-yellow-200 bg-yellow-50/85 text-yellow-900';
    default:
      return 'border-emerald-200 bg-emerald-50/90 text-emerald-900';
  }
}

export function IntelligencePage() {
  const [data, setData] = useState<IntelligencePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [forecastNotice, setForecastNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [selectedZone, setSelectedZone] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await apiRequest<IntelligencePayload>('/api/analytics/intelligence');
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load analytics intelligence.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleGenerateForecast() {
    setGenerating(true);
    setForecastNotice(null);
    try {
      await apiRequest('/api/analytics/generate-insights', { method: 'POST' });
      setForecastNotice({ type: 'ok', text: 'Fresh AI predictions generated from live database records.' });
      await loadData();
    } catch (err) {
      setForecastNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to generate forecast.',
      });
    } finally {
      setGenerating(false);
    }
  }

  function handleExportReport() {
    const link = document.createElement('a');
    link.href = '/api/analytics/export';
    link.setAttribute('download', 'civicos-intelligence-report.csv');
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  const activeZoneData = data?.heatmap.find((z) => z.zone === selectedZone) || null;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
            Data Intelligence
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            AI-powered analytics and predictive insights for proactive governance
          </p>
        </div>
        <button
          type="button"
          onClick={handleGenerateForecast}
          disabled={generating}
          className="inline-flex items-center gap-2 rounded-lg bg-[#103F60] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0A2A41] disabled:opacity-60 transition-colors"
        >
          {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          Run AI Forecast
        </button>
      </div>

      {forecastNotice && (
        <div
          className={`mb-5 rounded-lg border px-4 py-3 text-sm ${
            forecastNotice.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {forecastNotice.text}
        </div>
      )}

      {error && (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* KPI Row */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: 'Active Data Sources',
            value: data ? data.kpis.activeDataSources.toLocaleString() : '—',
            sub: 'Live database streams',
            icon: Database,
          },
          {
            label: 'Predictions Made',
            value: data ? data.kpis.predictionsMade.toLocaleString() : '—',
            sub: data ? `${data.kpis.resolutionEfficiency}% avg resolution` : 'Calculating',
            icon: Activity,
          },
          {
            label: 'Problem Hotspots',
            value: data ? data.kpis.problemHotspots.toLocaleString() : '—',
            sub: data ? `${data.kpis.delayedProjectsCount} delayed projects` : 'Monitoring zones',
            icon: AlertTriangle,
          },
          {
            label: 'Insights Generated',
            value: data ? data.kpis.insightsGenerated.toLocaleString() : '—',
            sub: data ? `From ${data.kpis.totalComplaints} complaints` : 'Updating',
            icon: Lightbulb,
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="flex items-start justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div>
                <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
                <p className="mt-2 font-display text-3xl font-bold text-slate-900 tabular-nums">
                  {kpi.value}
                </p>
                <p className="mt-1.5 text-xs font-medium text-emerald-600">{kpi.sub}</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-[#103F60]">
                <Icon className="h-5 w-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* AI Predictions & Recommendations */}
      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-5 flex items-center gap-2">
          <Lightbulb className="h-5 w-5 text-[#103F60]" />
          <h2 className="font-display text-lg font-bold text-slate-900">
            AI Predictions & Recommendations
          </h2>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : (
          <div className="space-y-4">
            {data?.predictions.slice(0, 6).map((pred) => (
              <div key={pred.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-slate-900">{pred.title}</h3>
                  <span className="text-xs text-slate-500">{pred.category}</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                  <span className={`rounded px-2 py-0.5 font-semibold ${severityBadge(pred.severity)}`}>
                    {pred.severity}
                  </span>
                  <span className="tabular-nums">
                    Probability: <strong className="text-slate-900">{pred.probability_pct}%</strong>
                  </span>
                  <span>{pred.timeframe}</span>
                  <span>{pred.zone}</span>
                </div>
                <div className="mt-3 rounded-lg bg-[#F0F5FA] px-3.5 py-2.5 text-xs text-slate-800">
                  <span className="font-bold">Recommendation:</span> {pred.recommendation}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Complaint Trends & Issue Categories */}
      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="mb-4 font-display text-lg font-bold text-slate-900">Complaint Trends</h2>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data?.complaintTrends || []} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                <Tooltip contentStyle={{ borderRadius: '8px', borderColor: '#e2e8f0', fontSize: '12px' }} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line type="monotone" dataKey="filed" name="Filed" stroke="#EA580C" strokeWidth={2.5} dot={{ r: 3.5 }} />
                <Line type="monotone" dataKey="resolved" name="Resolved" stroke="#10B981" strokeWidth={2.5} dot={{ r: 3.5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="mb-4 font-display text-lg font-bold text-slate-900">Issue Categories</h2>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data?.issueCategories || []}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={95}
                  stroke="#ffffff"
                  strokeWidth={2}
                >
                  {(data?.issueCategories || []).map((entry, idx) => (
                    <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: '8px', borderColor: '#e2e8f0', fontSize: '12px' }} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Resource Allocation Analysis */}
      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="mb-4 font-display text-lg font-bold text-slate-900">
          Resource Allocation Analysis
        </h2>
        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data?.resourceAllocation || []} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="sector" tick={{ fontSize: 12, fill: '#475569' }} />
              <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
              <Tooltip contentStyle={{ borderRadius: '8px', borderColor: '#e2e8f0', fontSize: '12px' }} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="current" name="Current" fill="#94A3B8" radius={[4, 4, 0, 0]} />
              <Bar dataKey="predictedNeed" name="Predicted Need" fill="#EA580C" radius={[4, 4, 0, 0]} />
              <Bar dataKey="aiRecommended" name="AI Recommended" fill="#10B981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Issue Density Heatmap */}
      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-[#103F60]" />
            <h2 className="font-display text-lg font-bold text-slate-900">Issue Density Heatmap</h2>
          </div>
          {activeZoneData && (
            <span className="text-xs font-medium text-slate-600 tabular-nums">
              {activeZoneData.zone}: {activeZoneData.unresolved} unresolved of {activeZoneData.issues} issues
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {data?.heatmap.map((zone) => (
            <button
              key={zone.zone}
              type="button"
              onClick={() => setSelectedZone(selectedZone === zone.zone ? null : zone.zone)}
              className={`rounded-xl border p-5 text-center transition-all hover:shadow-sm ${zoneTileStyle(zone.riskLevel)} ${
                selectedZone === zone.zone ? 'ring-2 ring-[#103F60]' : ''
              }`}
            >
              <p className="text-sm font-bold">{zone.zone}</p>
              <p className="mt-0.5 text-xs font-medium opacity-80">{zone.riskLevel}</p>
              <p className="mt-3 font-display text-3xl font-extrabold tabular-nums">
                {zone.issues}
              </p>
              <p className="mt-0.5 text-xs opacity-80">Issues</p>
            </button>
          ))}
        </div>
      </div>

      {/* Decision Support Summary */}
      <div className="rounded-2xl bg-[#103F60] p-6 text-white shadow-md sm:p-8">
        <h2 className="font-display text-2xl font-bold">Decision Support Summary</h2>
        <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-3">
          <div>
            <h3 className="text-sm font-bold text-sky-100">High Priority Actions</h3>
            <ul className="mt-2.5 space-y-2 text-sm text-white/90">
              {data?.decisionSummary.highPriorityActions.map((a) => (
                <li key={a}>• {a}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-bold text-sky-100">Budget Optimization</h3>
            <ul className="mt-2.5 space-y-2 text-sm text-white/90">
              {data?.decisionSummary.budgetOptimization.map((b) => (
                <li key={b}>• {b}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-bold text-sky-100">Predicted Outcomes</h3>
            <ul className="mt-2.5 space-y-2 text-sm text-white/90">
              {data?.decisionSummary.predictedOutcomes.map((o) => (
                <li key={o}>• {o}</li>
              ))}
            </ul>
          </div>
        </div>
        <button
          type="button"
          onClick={handleExportReport}
          className="mt-7 inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-[#103F60] hover:bg-slate-100 transition-colors"
        >
          <Download className="h-4 w-4" />
          Export Full Report
        </button>
      </div>
    </div>
  );
}
