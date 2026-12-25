import { useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { ChevronDown, LogOut, Mail, MapPin, Menu, Phone, Shield, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AuthModal } from './AuthModal';

const NAV_ITEMS = [
  { label: 'Home', to: '/' },
  { label: 'Dashboard', to: '/dashboard' },
  { label: 'Services', to: '/services' },
  { label: 'AI Assistant', to: '/ai-assistant' },
  { label: 'Data Intelligence', to: '/data-intelligence' },
];

export function Layout({ children }: { children: ReactNode }) {
  const { user, hasAdmin, openAuthModal, logout, claimAdmin } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [claimMessage, setClaimMessage] = useState<string | null>(null);

  async function handleClaimAdmin() {
    setClaimMessage(null);
    try {
      await claimAdmin();
      setClaimMessage('Admin role enabled for this session.');
      setMenuOpen(false);
    } catch (err) {
      setClaimMessage(err instanceof Error ? err.message : 'Unable to claim admin role.');
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F4F6F9] text-slate-900">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0A2A41] font-display text-lg font-extrabold text-white">
              C
            </span>
            <span className="font-display text-xl font-bold tracking-tight text-[#0A2A41]">
              CivicOS
            </span>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `whitespace-nowrap shrink-0 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors xl:px-4 ${
                    isActive
                      ? 'bg-[#103F60] text-white'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-[#103F60]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden items-center gap-2.5 shrink-0 lg:flex">
            {user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#103F60] text-xs font-semibold text-white">
                    {user.name.charAt(0).toUpperCase()}
                  </span>
                  <span className="max-w-[120px] truncate">{user.name}</span>
                  <ChevronDown className="h-4 w-4 text-slate-500" />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-60 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
                    <div className="border-b border-slate-100 px-3 py-2">
                      <p className="truncate text-sm font-semibold text-slate-900">{user.name}</p>
                      <p className="truncate text-xs text-slate-500">{user.email}</p>
                      <p className="mt-1 text-xs font-medium capitalize text-[#103F60]">
                        {user.role} · {user.zone}
                      </p>
                    </div>
                    {!hasAdmin && user.role === 'citizen' && (
                      <button
                        type="button"
                        onClick={handleClaimAdmin}
                        className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#103F60] hover:bg-slate-100"
                      >
                        <Shield className="h-4 w-4" />
                        Enable First-Run Admin
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        logout();
                      }}
                      className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-50"
                    >
                      <LogOut className="h-4 w-4" />
                      Sign Out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="whitespace-nowrap shrink-0 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => openAuthModal('signup')}
                  className="whitespace-nowrap shrink-0 rounded-lg bg-[#103F60] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0A2A41] transition-colors"
                >
                  Sign Up
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="rounded-lg p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {claimMessage && (
          <div className="border-t border-emerald-200 bg-emerald-50 px-4 py-2 text-center text-xs font-medium text-emerald-800">
            {claimMessage}
          </div>
        )}

        {mobileOpen && (
          <div className="border-t border-slate-200 bg-white px-4 pb-4 pt-2 lg:hidden">
            <nav className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `rounded-lg px-3 py-2.5 text-sm font-medium ${
                      isActive ? 'bg-[#103F60] text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
            <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3">
              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    logout();
                  }}
                  className="w-full rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-600"
                >
                  Sign Out ({user.name})
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      openAuthModal('login');
                    }}
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700"
                  >
                    Login
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      openAuthModal('signup');
                    }}
                    className="flex-1 rounded-lg bg-[#103F60] px-3 py-2 text-sm font-semibold text-white"
                  >
                    Sign Up
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="bg-[#0B192C] text-slate-300">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="mb-3 flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-md bg-white font-display text-base font-extrabold text-[#0B192C]">
                  C
                </span>
                <span className="font-display text-lg font-bold text-white">CivicOS</span>
              </div>
              <p className="max-w-xs text-sm leading-relaxed text-slate-400">
                One Platform. Intelligent Governance. Transparent infrastructure, digital public services, and AI-guided citizen support.
              </p>
            </div>

            <div>
              <h3 className="mb-3 text-sm font-semibold text-white">Quick Links</h3>
              <ul className="space-y-2 text-sm">
                <li>
                  <Link to="/" className="text-slate-400 hover:text-white transition-colors">
                    Home
                  </Link>
                </li>
                <li>
                  <Link to="/dashboard" className="text-slate-400 hover:text-white transition-colors">
                    Transparency Dashboard
                  </Link>
                </li>
                <li>
                  <Link to="/services" className="text-slate-400 hover:text-white transition-colors">
                    Public Services
                  </Link>
                </li>
                <li>
                  <Link to="/ai-assistant" className="text-slate-400 hover:text-white transition-colors">
                    AI Assistant
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="mb-3 text-sm font-semibold text-white">Resources</h3>
              <ul className="space-y-2 text-sm">
                <li>
                  <Link to="/data-intelligence" className="text-slate-400 hover:text-white transition-colors">
                    Data Intelligence
                  </Link>
                </li>
                <li>
                  <Link to="/services" className="text-slate-400 hover:text-white transition-colors">
                    Track Application
                  </Link>
                </li>
                <li>
                  <Link to="/services" className="text-slate-400 hover:text-white transition-colors">
                    File a Complaint
                  </Link>
                </li>
                <li>
                  <Link to="/ai-assistant" className="text-slate-400 hover:text-white transition-colors">
                    Help Center
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="mb-3 text-sm font-semibold text-white">Contact</h3>
              <ul className="space-y-2.5 text-sm text-slate-400">
                <li className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <span>Government Complex, Capital City</span>
                </li>
                <li className="flex items-center gap-2">
                  <Phone className="h-4 w-4 shrink-0 text-slate-400" />
                  <span className="tabular-nums">1800-XXX-XXXX</span>
                </li>
                <li className="flex items-center gap-2">
                  <Mail className="h-4 w-4 shrink-0 text-slate-400" />
                  <span>support@civicos.gov</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 border-t border-slate-800 pt-6 text-center text-xs text-slate-400">
            © 2026 CivicOS. All rights reserved. A National Digital Governance Initiative.
          </div>
        </div>
      </footer>

      <AuthModal />
    </div>
  );
}
