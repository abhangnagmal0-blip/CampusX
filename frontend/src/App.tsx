import { useCallback, useState } from 'react';
import { Command, Menu, Search } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ROLE_DASHBOARD_DATA } from './data/stage3MockData';
import type { Role } from './types/auth';
import { AuthPages } from './components/AuthPages';
import { Sidebar } from './components/Sidebar';
import { HeroBannerCarousel } from './components/HeroBannerCarousel';
import { KpiStrip } from './components/KpiStrip';
import { ScheduleTimelineCard } from './components/ScheduleTimelineCard';
import { RightRail } from './components/RightRail';
import { ChatbotWidget } from './components/ChatbotWidget';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { RoleViews } from './components/RoleViews';
import { CommandPalette } from './components/layout/CommandPalette';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { useKeyboardShortcut } from './hooks/useKeyboardShortcut';

const ALL_ROLES: Role[] = ['STUDENT', 'TEACHER', 'HOD', 'ADMIN'];

function WorkspaceShell() {
  const {
    user,
    activeRole,
    mode,
    isBootstrapping,
    setActiveRole,
    signOut,
  } = useAuth();

  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeNav, setActiveNav] = useState('home');
  const [changePwOpen, setChangePwOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const togglePalette = useCallback((e: KeyboardEvent) => {
    e.preventDefault();
    setPaletteOpen((v) => !v);
  }, []);
  useKeyboardShortcut('k', togglePalette, { metaOrCtrl: true });

  if (isBootstrapping) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5]">
        <div className="rounded-xl border border-[#E7E2D8] bg-white px-6 py-4 text-sm font-semibold text-[#57534E] shadow-card">
          Restoring CampusX session...
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPages />;
  }

  const data = ROLE_DASHBOARD_DATA[activeRole];
  const firstName = user.fullName.split(' ')[0] || user.fullName;

  const handleSelectNav = (id: string) => {
    setActiveNav(id);
    setMobileMenuOpen(false);
  };

  const handleSwitchRole = (role: Role) => {
    setActiveRole(role);
    setActiveNav('home');
  };

  return (
    <div className="flex min-h-screen bg-[#FAF8F5] text-[#1C1917]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#1B5E4A] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      {/* Desktop Left Sidebar */}
      <div className="hidden md:block">
        <Sidebar
          expanded={sidebarExpanded}
          onToggleExpand={() => setSidebarExpanded((v) => !v)}
          sections={data.navSections}
          activeNav={activeNav}
          onSelectNav={handleSelectNav}
          user={user}
          activeRole={activeRole}
          roleSubtitle={data.roleLabel}
          mode={mode}
          onSwitchRole={handleSwitchRole}
          onOpenChangePassword={() => setChangePwOpen(true)}
          onSignOut={signOut}
        />
      </div>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-[#1C1917]/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10">
            <Sidebar
              expanded={true}
              onToggleExpand={() => setMobileMenuOpen(false)}
              sections={data.navSections}
              activeNav={activeNav}
              onSelectNav={handleSelectNav}
              user={user}
              activeRole={activeRole}
              roleSubtitle={data.roleLabel}
              mode={mode}
              onSwitchRole={handleSwitchRole}
              onOpenChangePassword={() => setChangePwOpen(true)}
              onSignOut={signOut}
            />
          </div>
        </div>
      )}

      {/* Main Content + Sticky Top Header */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E2D8] bg-[#FAF8F5]/95 px-4 py-3 backdrop-blur sm:px-7 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#E7E2D8] bg-white text-[#57534E] md:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="font-display text-[20px] font-bold tracking-tight text-[#1C1917] sm:text-[22px]">
              Welcome, {firstName}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {/* Command Palette Trigger */}
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#E7E2D8] bg-white px-3 text-xs font-medium text-[#57534E] hover:bg-[#EAE5DC]"
            >
              <Search className="h-3.5 w-3.5 text-[#78716C]" />
              <span className="hidden sm:inline">Quick jump...</span>
              <kbd className="hidden items-center gap-0.5 rounded bg-[#F2EFE9] px-1.5 py-0.5 font-mono text-[10px] text-[#57534E] sm:inline-flex">
                <Command className="h-2.5 w-2.5" />K
              </kbd>
            </button>

            {/* Role Switcher in Header (Preview Mode or multi-role DB users) */}
            {(mode === 'preview' || user.roles.length > 1) && (
              <div
                role="group"
                aria-label="Role switcher"
                className="hidden items-center gap-1 rounded-lg border border-[#E7E2D8] bg-white p-0.5 sm:inline-flex"
              >
                {(mode === 'preview' ? ALL_ROLES : user.roles).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => handleSwitchRole(r)}
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                      activeRole === r
                        ? 'bg-[#1B5E4A] text-white'
                        : 'text-[#57534E] hover:bg-[#EAE5DC]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            )}

            <span className="rounded-full border border-[#1B5E4A]/20 bg-[#E6F2EE] px-2.5 py-1 text-[11px] font-semibold text-[#1B5E4A]">
              {activeRole} {mode === 'preview' ? '• Preview' : '• Live'}
            </span>
          </div>
        </header>

        <main id="main-content" className="min-w-0 flex-1 overflow-y-auto px-4 py-6 pb-24 sm:px-7 md:pb-8 lg:px-8">
          <div className="mx-auto flex max-w-[1440px] flex-col gap-6 xl:flex-row">
            <div className="min-w-0 flex-1 space-y-6">
              {activeNav === 'home' ? (
                <>
                  <KpiStrip role={activeRole} onNavigate={handleSelectNav} />
                  <HeroBannerCarousel
                    slides={data.heroSlides}
                    onNavigate={handleSelectNav}
                  />
                  <ScheduleTimelineCard weeks={data.weeks} />
                </>
              ) : (
                <RoleViews
                  viewId={activeNav}
                  role={activeRole}
                  mode={mode}
                  onBackHome={() => setActiveNav('home')}
                />
              )}
            </div>

            <RightRail data={data} role={activeRole} onNavigate={handleSelectNav} />
          </div>
        </main>
      </div>

      <MobileBottomNav
        sections={data.navSections}
        activeNav={activeNav}
        onSelectNav={handleSelectNav}
        onOpenMore={() => setMobileMenuOpen(true)}
      />

      <ChatbotWidget role={activeRole} />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        sections={data.navSections}
        onSelect={handleSelectNav}
      />

      <ChangePasswordModal
        open={changePwOpen || (mode === 'authenticated' && user.mustChangePassword)}
        forced={mode === 'authenticated' && user.mustChangePassword}
        onClose={() => setChangePwOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <WorkspaceShell />
    </AuthProvider>
  );
}
