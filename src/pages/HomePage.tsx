import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  FileText,
  Map,
  Shield,
  Sparkles,
  Users,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { MapPin, OverviewStats } from '../lib/types';
import { useAuth } from '../context/AuthContext';
import { ProjectMap } from '../components/ProjectMap';

const HERO_IMAGE = '/src/assets/images/civic_hero_backdrop_1797849791943.jpg';

const SOLUTIONS = [
  {
    title: 'Transparency Dashboard',
    description:
      'Real-time tracking of government projects, budgets, and progress with interactive maps and citizen feedback.',
    to: '/dashboard',
    icon: Map,
    iconBg: 'bg-sky-50 text-[#103F60]',
  },
  {
    title: 'Public Services',
    description:
      'Zero-wait digital services with automated token generation, document applications, and complaint filing.',
    to: '/services',
    icon: Shield,
    iconBg: 'bg-emerald-50 text-emerald-700',
  },
  {
    title: 'AI Assistant',
    description:
      'Voice-powered multilingual assistant to guide citizens through services, forms, and queries instantly.',
    to: '/ai-assistant',
    icon: Bot,
    iconBg: 'bg-indigo-50 text-indigo-700',
  },
  {
    title: 'Data Intelligence',
    description:
      'AI-powered analytics and predictions for proactive governance and resource optimization.',
    to: '/data-intelligence',
    icon: Sparkles,
    iconBg: 'bg-amber-50 text-amber-700',
  },
];

export function HomePage() {
  const { openAuthModal, user } = useAuth();
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [mapPins, setMapPins] = useState<MapPin[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<{ stats: OverviewStats; mapPins: MapPin[] }>('/api/overview')
      .then((res) => {
        if (!active) return;
        setStats(res.stats);
        setMapPins(res.mapPins);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load platform overview.');
      });
    return () => {
      active = false;
    };
  }, []);

  const statCards = [
    {
      label: 'Projects Tracked',
      value: stats ? stats.projectsTracked.toLocaleString() : '—',
      sub: stats ? `${stats.applicationsSubmitted} applications logged` : 'Loading live data',
      subColor: 'text-emerald-600',
      icon: FileText,
    },
    {
      label: 'Complaints Resolved',
      value: stats ? stats.complaintsResolved.toLocaleString() : '—',
      sub: stats ? `${stats.resolutionRate}% resolution rate` : 'Loading live data',
      subColor: 'text-emerald-600',
      icon: CheckCircle2,
    },
    {
      label: 'Active Services',
      value: stats ? stats.activeServices.toLocaleString() : '—',
      sub: 'Available 24/7',
      subColor: 'text-emerald-600',
      icon: Users,
    },
    {
      label: 'AI Interactions',
      value: stats ? stats.aiInteractions.toLocaleString() : '—',
      sub: 'Verified assistant queries',
      subColor: 'text-emerald-600',
      icon: Bot,
    },
  ];

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-[#0A2A41] text-white">
        <img
          src={HERO_IMAGE}
          alt="Modern civic governance headquarters at twilight"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-40"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(135deg, rgba(10,42,65,0.92) 0%, rgba(16,63,96,0.82) 55%, rgba(7,29,46,0.94) 100%)',
          }}
        />
        <div className="relative mx-auto max-w-5xl px-4 py-24 text-center sm:px-6 lg:py-32">
          <h1 className="font-display text-5xl font-extrabold tracking-tight text-white sm:text-6xl lg:text-7xl">
            CivicOS
          </h1>
          <p className="mt-4 font-display text-xl font-medium text-sky-100 sm:text-2xl">
            The Operating System for Smart Governance
          </p>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-slate-200 sm:text-lg">
            One Platform. Intelligent Governance. Empowering citizens with transparency,
            efficiency, and AI-powered services.
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 rounded-lg bg-[#1B6CA8] px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#15598c] transition-colors whitespace-nowrap"
            >
              Explore Dashboard
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/services"
              className="inline-flex items-center gap-2 rounded-lg border border-white/30 bg-white/10 px-6 py-3 text-sm font-semibold text-white backdrop-blur-xs hover:bg-white/20 transition-colors whitespace-nowrap"
            >
              Access Services
            </Link>
          </div>
        </div>
      </section>

      {/* Live Statistics Strip */}
      <section className="mx-auto -mt-10 max-w-6xl px-4 sm:px-6 lg:px-8 relative z-10">
        {error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {statCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="flex items-start justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div>
                  <p className="text-xs font-medium text-slate-500">{card.label}</p>
                  <p className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                    {card.value}
                  </p>
                  <p className={`mt-1.5 text-xs font-medium ${card.subColor}`}>{card.sub}</p>
                </div>
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[#103F60]">
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Comprehensive Governance Solutions */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="text-center">
          <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Comprehensive Governance Solutions
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-base text-slate-600">
            Integrated platform for transparent, efficient, and citizen-centric governance
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2">
          {SOLUTIONS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.title}
                to={item.to}
                className="group rounded-2xl border border-slate-200 bg-white p-8 shadow-xs transition-all hover:border-[#103F60]/35 hover:shadow-md"
              >
                <div className={`mb-5 flex h-12 w-12 items-center justify-center rounded-xl ${item.iconBg}`}>
                  <Icon className="h-6 w-6" />
                </div>
                <h3 className="font-display text-xl font-bold text-slate-900">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.description}</p>
                <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#103F60] group-hover:gap-2.5 transition-all">
                  Learn More
                  <ArrowRight className="h-4 w-4" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Live Governance Monitoring Map Preview */}
      <section className="bg-white py-20 border-y border-slate-200">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              Live Governance Monitoring
            </h2>
            <p className="mt-3 text-base text-slate-600">
              Track active government infrastructure projects across zones in real time
            </p>
          </div>

          <div className="mt-10 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-3 shadow-sm">
            <div className="relative">
              <ProjectMap pins={mapPins} heightClass="h-[380px]" interactive={false} />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center bg-gradient-to-t from-slate-950/35 to-transparent p-6">
                <Link
                  to="/dashboard"
                  className="pointer-events-auto inline-flex items-center gap-2 rounded-lg bg-[#103F60] px-5 py-2.5 text-sm font-semibold text-white shadow-md hover:bg-[#0A2A41] transition-colors"
                >
                  View Full Map
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Call to Action */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="rounded-2xl bg-[#103F60] px-6 py-14 text-center text-white shadow-md sm:px-12">
          <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
            Join the Digital Governance Revolution
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-base text-sky-100">
            Create your citizen account and access all public services, application tracking, and AI guidance instantly.
          </p>
          <div className="mt-8">
            {user ? (
              <Link
                to="/services"
                className="inline-flex items-center gap-2 rounded-lg bg-white px-6 py-3 text-sm font-semibold text-[#103F60] hover:bg-slate-100 transition-colors"
              >
                Open Public Services
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal('signup')}
                className="inline-flex items-center gap-2 rounded-lg bg-white px-6 py-3 text-sm font-semibold text-[#103F60] hover:bg-slate-100 transition-colors"
              >
                Get Started Today
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
