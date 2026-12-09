import { useState } from 'react';
import {
  Activity,
  AlertOctagon,
  BarChart3,
  Bell,
  Bot,
  Boxes,
  ChevronRight,
  LayoutDashboard,
  Menu,
  PackageCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  Route,
  Shield,
  Truck,
  X,
} from 'lucide-react';
import { DemoBanner } from '@/components/DemoBanner';
import { StatusBadge } from '@/components/StatusBadge';
import { useEmergency } from '@/state/EmergencyContext';
import { cn } from '@/lib/utils';
import type { PageId } from '@/types/emergency';

export interface NavItem {
  id: PageId;
  label: string;
  Icon: typeof LayoutDashboard;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { id: 'incidents', label: 'Emergency Incidents', Icon: AlertOctagon },
  { id: 'agents', label: 'AI Agent Swarm', Icon: Bot },
  { id: 'supplies', label: 'Supply Network', Icon: Boxes },
  { id: 'routes', label: 'Route Intelligence', Icon: Route },
  { id: 'fleet', label: 'Fleet Management', Icon: Truck },
  { id: 'deliveries', label: 'Delivery Tracking', Icon: PackageCheck },
  { id: 'analytics', label: 'Analytics', Icon: BarChart3 },
];

interface LayoutProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  feedback: { ok: boolean; message: string } | null;
  onDismissFeedback: () => void;
  children: React.ReactNode;
}

export function Layout({
  activePage,
  onNavigate,
  feedback,
  onDismissFeedback,
  children,
}: LayoutProps) {
  const {
    kpis,
    connectionMode,
    isLoading,
    isSyncing,
    backendError,
    retryConnection,
    resetDemoScenario,
  } = useEmergency();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [compactNav, setCompactNav] = useState(false);

  const handleSelectPage = (page: PageId) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  const currentNav = NAV_ITEMS.find((n) => n.id === activePage) ?? NAV_ITEMS[0]!;

  return (
    <div className="min-h-screen bg-[#081522] text-[#F0F6FA]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-[#38D6C3] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#081522]"
      >
        Skip to main content
      </a>

      <div className="flex min-h-screen">
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-30 bg-black/75 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
        )}

        {/* Emergency Operations Sidebar Navigation */}
        <aside
          aria-label="Command Center Sidebar"
          className={cn(
            'fixed inset-y-0 left-0 z-40 flex flex-col border-r border-[#203849] bg-[#0C1C2B] transition-all duration-200 lg:static lg:translate-x-0',
            compactNav ? 'lg:w-20' : 'w-64',
            mobileMenuOpen ? 'translate-x-0 w-64' : '-translate-x-full'
          )}
        >
          <div className="flex h-14 items-center justify-between border-b border-[#203849] px-3.5">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-[#38D6C3]/45 bg-[#102535] text-[#38D6C3]">
                <Shield className="h-4 w-4" aria-hidden="true" />
              </div>
              {!compactNav && (
                <div className="truncate">
                  <p className="text-sm font-semibold tracking-wide text-[#F0F6FA]">
                    RESQNET AI
                  </p>
                  <p className="font-mono text-[10px] text-[#38D6C3]">
                    3D OPS COMMAND
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setCompactNav((c) => !c)}
              className="hidden rounded p-1 text-[#9DB1BF] hover:bg-[#102535] hover:text-[#F0F6FA] lg:inline-flex"
              aria-label={compactNav ? 'Expand navigation sidebar' : 'Collapse to compact navigation'}
              title={compactNav ? 'Expand sidebar' : 'Compact sidebar'}
            >
              {compactNav ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded p-1 text-[#9DB1BF] hover:bg-[#102535] lg:hidden"
              aria-label="Close navigation menu"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <nav aria-label="Primary Navigation" className="flex-1 space-y-1 p-2.5">
            {NAV_ITEMS.map(({ id, label, Icon }) => {
              const isActive = activePage === id;
              let badge: number | null = null;
              if (id === 'incidents') badge = kpis.activeEmergencies;
              if (id === 'deliveries') badge = kpis.pendingDeliveries;

              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSelectPage(id)}
                  aria-current={isActive ? 'page' : undefined}
                  aria-label={label}
                  title={compactNav ? label : undefined}
                  className={cn(
                    'ops-nav-item flex w-full items-center rounded-r border-l-2 py-2 text-left text-xs font-medium',
                    compactNav ? 'justify-center px-2' : 'justify-between px-3',
                    isActive
                      ? 'border-l-[#38D6C3] bg-[#102535] text-[#F0F6FA]'
                      : 'border-l-transparent text-[#9DB1BF] hover:bg-[#102535]/60 hover:text-[#F0F6FA]'
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon
                      className={cn(
                        'h-4 w-4 shrink-0',
                        isActive ? 'text-[#38D6C3]' : 'text-[#6F8796]'
                      )}
                      aria-hidden="true"
                    />
                    {!compactNav && <span>{label}</span>}
                  </span>
                  {!compactNav && badge !== null && (
                    <span
                      className={cn(
                        'rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold',
                        id === 'incidents' && kpis.criticalIncidents > 0
                          ? 'bg-[#EF6464]/15 text-[#EF6464]'
                          : 'bg-[#081522] text-[#9DB1BF]'
                      )}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* System Status Footer */}
          <div className="border-t border-[#203849] p-3">
            <div className="rounded border border-[#203849] bg-[#081522] p-2.5">
              <div
                className={cn(
                  'flex items-center',
                  compactNav ? 'justify-center' : 'justify-between'
                )}
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F0F6FA]">
                  <Radio
                    className={cn(
                      'h-3.5 w-3.5 shrink-0',
                      connectionMode === 'backend_live'
                        ? 'text-[#53C99A]'
                        : connectionMode === 'loading'
                          ? 'text-[#38D6C3]'
                          : 'text-[#E9AE58]'
                    )}
                    aria-hidden="true"
                  />
                  {!compactNav && <span>System Status</span>}
                </span>
                {!compactNav && (
                  <span className="font-mono text-[10px] text-[#38D6C3]">
                    {connectionMode === 'backend_live'
                      ? 'ONLINE'
                      : connectionMode === 'loading'
                        ? 'SYNCING'
                        : 'FALLBACK'}
                  </span>
                )}
              </div>
              {!compactNav && (
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#9DB1BF]">
                  {connectionMode === 'backend_live'
                    ? 'FastAPI + SQLite + 6-Agent Swarm connected.'
                    : connectionMode === 'loading'
                      ? 'Connecting to FastAPI backend...'
                      : 'Offline deterministic fallback mode.'}
                </p>
              )}
            </div>
          </div>
        </aside>

        {/* Main Command Shell */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[#203849] bg-[#0C1C2B]/95 px-4 backdrop-blur sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="rounded border border-[#203849] bg-[#102535] p-1.5 text-[#F0F6FA] hover:border-[#38D6C3]/50 lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div>
                <div className="hidden items-center gap-1 font-mono text-[11px] text-[#9DB1BF] sm:flex">
                  <span>RESQNET AI</span>
                  <ChevronRight className="h-3 w-3 text-[#6F8796]" aria-hidden="true" />
                  <span>Telangana Operations</span>
                  <ChevronRight className="h-3 w-3 text-[#6F8796]" aria-hidden="true" />
                  <span className="text-[#38D6C3]">{currentNav.label}</span>
                </div>
                <h1 className="text-sm font-semibold text-[#F0F6FA] sm:text-base">
                  {currentNav.label}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="hidden items-center gap-1.5 rounded border border-[#203849] bg-[#081522] px-2.5 py-1 font-mono text-[11px] md:flex">
                <Activity
                  className={cn(
                    'h-3.5 w-3.5',
                    connectionMode === 'backend_live'
                      ? 'text-[#53C99A]'
                      : connectionMode === 'loading'
                        ? 'text-[#38D6C3]'
                        : 'text-[#E9AE58]'
                  )}
                  aria-hidden="true"
                />
                <span className="text-[#9DB1BF]">
                  {connectionMode === 'backend_live'
                    ? 'API Connected'
                    : connectionMode === 'loading'
                      ? 'Connecting...'
                      : 'Fallback Mode'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => handleSelectPage('incidents')}
                aria-label={`Critical incident notifications: ${kpis.criticalIncidents}`}
                className="inline-flex items-center gap-1.5 rounded border border-[#203849] bg-[#102535] px-2.5 py-1 text-xs font-medium text-[#F0F6FA] transition hover:border-[#38D6C3]/50"
              >
                <Bell
                  className={cn(
                    'h-3.5 w-3.5',
                    kpis.criticalIncidents > 0 ? 'text-[#EF6464]' : 'text-[#9DB1BF]'
                  )}
                  aria-hidden="true"
                />
                <span className="font-mono text-[11px]">{kpis.criticalIncidents}</span>
              </button>

              <StatusBadge variant="demo" customLabel="DEMO DATA" />

              <span className="hidden rounded border border-[#203849] bg-[#081522] px-2.5 py-1 font-mono text-[11px] text-[#9DB1BF] xl:inline-block">
                Dispatcher Console
              </span>
            </div>
          </header>

          <main id="main-content" className="flex-1 space-y-5 p-4 sm:p-6">
            <DemoBanner
              connectionMode={connectionMode}
              isLoading={isLoading}
              isSyncing={isSyncing}
              backendError={backendError}
              onRetry={() => void retryConnection()}
              onReset={() => void resetDemoScenario()}
            />

            <div aria-live="polite" aria-atomic="true">
              {feedback && (
                <div
                  role={feedback.ok ? 'status' : 'alert'}
                  aria-label="Action Feedback"
                  className={cn(
                    'flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs',
                    feedback.ok
                      ? 'border-[#53C99A]/45 bg-[#53C99A]/10 text-[#F0F6FA]'
                      : 'border-[#EF6464]/45 bg-[#EF6464]/10 text-[#F0F6FA]'
                  )}
                >
                  <span>{feedback.message}</span>
                  <button
                    type="button"
                    onClick={onDismissFeedback}
                    className="rounded px-2 py-1 font-semibold text-[#9DB1BF] hover:bg-[#102535] hover:text-[#F0F6FA]"
                    aria-label="Dismiss notification"
                  >
                    Dismiss
                  </button>
                </div>
              )}
            </div>

            <div key={activePage} className="ops-page-transition">
              {children}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
