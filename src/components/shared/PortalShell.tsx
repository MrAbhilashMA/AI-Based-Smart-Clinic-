import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export interface PortalNavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  to?: string;
}

interface PortalShellProps {
  portal: 'patient' | 'reception' | 'doctor';
  brandLabel: string;
  accentBgClass: string;
  accentTextClass: string;
  subtitle?: string;
  onRefresh?: () => void;
  refreshing?: boolean;
  navItems?: PortalNavItem[];
  activeNavId?: string;
  onSelectNav?: (id: string) => void;
  children: React.ReactNode;
}

/**
 * Isolated single-portal chrome with collapsible desktop sidebar, mobile drawer,
 * and frosted-glass sticky top bar.
 * IMPORTANT: Each portal shell NEVER exposes links, menus, or references
 * to any other role's portal.
 */
export function PortalShell({
  portal,
  brandLabel,
  accentBgClass,
  accentTextClass,
  subtitle,
  onRefresh,
  refreshing,
  navItems = [],
  activeNavId,
  onSelectNav,
  children,
}: PortalShellProps) {
  const { user, logout, navigate } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const hasSidebar = navItems.length > 0 && (Boolean(onSelectNav) || navItems.some((i) => Boolean(i.to)));

  const handleLogout = async () => {
    await logout();
    navigate(`/${portal === 'patient' ? 'patient' : portal}`, true);
  };

  const handlePickNav = (id: string) => {
    onSelectNav?.(id);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#F4F7FA] text-[#0F1F38]">
      {/* Collapsible Desktop Sidebar */}
      {hasSidebar && (
        <aside
          className={`hidden lg:flex flex-col shrink-0 bg-white border-r border-[#E2E8F0] transition-[width] duration-200 sticky top-0 h-screen no-print ${
            collapsed ? 'w-[74px]' : 'w-[244px]'
          }`}
        >
          <div className="h-16 px-4 flex items-center justify-between border-b border-[#E2E8F0]">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-8 h-8 rounded-lg ${accentBgClass} text-white font-display font-bold text-xs flex items-center justify-center shrink-0`}
              >
                SC
              </span>
              {!collapsed && (
                <div className="min-w-0">
                  <p className="font-display font-bold text-sm text-[#0F1F38] truncate leading-tight">
                    {brandLabel}
                  </p>
                  <p className={`text-[10px] font-semibold truncate leading-tight ${accentTextClass}`}>
                    {portal === 'patient'
                      ? 'Patient Portal'
                      : portal === 'reception'
                      ? 'Reception Desk'
                      : 'Doctor Workspace'}
                  </p>
                </div>
              )}
            </div>
          </div>

          <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Portal sections">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = item.id === activeNavId;
              const cls = `w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer min-h-[42px] ${
                collapsed ? 'justify-center px-0' : ''
              } ${
                active
                  ? `${accentBgClass} text-white shadow-xs`
                  : 'text-[#334155] hover:bg-[#EDF7F6] hover:text-[#0F1F38]'
              }`;
              const inner = (
                <>
                  <Icon className="w-4 h-4 shrink-0" />
                  {!collapsed && <span className="truncate flex-1 text-left">{item.label}</span>}
                  {!collapsed && typeof item.badge === 'number' && item.badge > 0 && (
                    <span
                      className={`font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded-md tabular-nums ${
                        active ? 'bg-white/20 text-white' : 'bg-[#EDF7F6] text-[#095E5A]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </>
              );
              if (item.to) {
                return (
                  <NavLink
                    key={item.id}
                    to={item.to}
                    title={collapsed ? item.label : undefined}
                    aria-current={active ? 'page' : undefined}
                    className={cls}
                  >
                    {inner}
                  </NavLink>
                );
              }
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handlePickNav(item.id)}
                  title={collapsed ? item.label : undefined}
                  aria-current={active ? 'page' : undefined}
                  className={cls}
                >
                  {inner}
                </button>
              );
            })}
          </nav>

          <div className="p-3 border-t border-[#E2E8F0] space-y-1">
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#52637A] hover:bg-[#F1F5F9] hover:text-[#0F1F38] transition-colors cursor-pointer ${
                collapsed ? 'justify-center px-0' : ''
              }`}
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4 shrink-0" />
              ) : (
                <>
                  <PanelLeftClose className="w-4 h-4 shrink-0" />
                  <span>Collapse</span>
                </>
              )}
            </button>
          </div>
        </aside>
      )}

      {/* Mobile Slide-Over Navigation Drawer */}
      {hasSidebar && mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-[#091324]/45 backdrop-blur-xs no-print"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside
            className="w-[264px] max-w-[82vw] h-full bg-white shadow-xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-16 px-4 flex items-center justify-between border-b border-[#E2E8F0]">
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-8 h-8 rounded-lg ${accentBgClass} text-white font-display font-bold text-xs flex items-center justify-center`}
                >
                  SC
                </span>
                <p className="font-display font-bold text-sm text-[#0F1F38]">{brandLabel}</p>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Mobile portal sections">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = item.id === activeNavId;
                const cls = `w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? `${accentBgClass} text-white`
                    : 'text-[#334155] hover:bg-[#EDF7F6]'
                }`;
                const inner = (
                  <>
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate flex-1 text-left">{item.label}</span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span
                        className={`font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded-md tabular-nums ${
                          active ? 'bg-white/20 text-white' : 'bg-[#EDF7F6] text-[#095E5A]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </>
                );
                if (item.to) {
                  return (
                    <NavLink
                      key={item.id}
                      to={item.to}
                      onClick={() => setMobileNavOpen(false)}
                      aria-current={active ? 'page' : undefined}
                      className={cls}
                    >
                      {inner}
                    </NavLink>
                  );
                }
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handlePickNav(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={cls}
                  >
                    {inner}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 glass-nav border-b border-[#E2E8F0] no-print">
          <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              {hasSidebar && (
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(true)}
                  aria-label="Open navigation menu"
                  className="lg:hidden p-2 rounded-lg text-[#293E5C] hover:bg-slate-100 cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center"
                >
                  <Menu className="w-5 h-5" />
                </button>
              )}

              <span
                className={`w-8 h-8 rounded-lg ${accentBgClass} text-white font-display font-bold text-xs flex items-center justify-center shrink-0 ${
                  hasSidebar ? 'lg:hidden' : ''
                }`}
              >
                SC
              </span>
              <div className="min-w-0">
                <p className="font-display font-bold text-sm sm:text-base text-[#0F1F38] tracking-tight whitespace-nowrap truncate leading-tight">
                  {hasSidebar ? subtitle || brandLabel : brandLabel}
                </p>
                {!hasSidebar && subtitle && (
                  <p className={`text-[11px] font-medium truncate leading-tight ${accentTextClass}`}>
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {onRefresh && (
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={refreshing}
                  aria-label="Sync latest data"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#293E5C] bg-white hover:bg-[#EDF7F6] border border-[#E2E8F0] rounded-xl transition-colors cursor-pointer min-h-[38px] disabled:opacity-60 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">Refresh</span>
                </button>
              )}

              {user && (
                <div className="hidden md:flex items-center gap-2 pr-3 border-r border-[#E2E8F0] text-right">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#0F1F38] max-w-[160px] truncate">
                      {user.displayName}
                    </p>
                    <p className="text-[11px] text-[#64748B] truncate max-w-[160px]">
                      {user.loginId}
                    </p>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#293E5C] hover:text-red-700 hover:bg-red-50 bg-white border border-[#E2E8F0] rounded-xl transition-colors cursor-pointer min-h-[38px] whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
