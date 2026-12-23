import { useState } from 'react';
import { Menu } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ROLE_DASHBOARD_DATA } from './data/stage3MockData';
import { AuthPages } from './components/AuthPages';
import { Sidebar } from './components/Sidebar';
import { HeroBannerCarousel } from './components/HeroBannerCarousel';
import { KpiStrip } from './components/KpiStrip';
import { ScheduleTimelineCard } from './components/ScheduleTimelineCard';
import { RightRail } from './components/RightRail';
import { ChatbotWidget } from './components/ChatbotWidget';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { RoleViews } from './components/RoleViews';

function WorkspaceShell() {
  const {
    user,
    activeRole,
    mode,
    isBootstrapping,
    setActiveRole,
    signOut,
  } = useAuth();

  // Matches the two screenshots: starts collapsed or toggleable into full sidebar
  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeNav, setActiveNav] = useState('home');
  const [changePwOpen, setChangePwOpen] = useState(false);

  if (isBootstrapping) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-4 text-sm font-semibold text-slate-600 shadow-card">
          Restoring CampusX session...
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPages />;
  }

  // Enforce mandatory password change before rendering any workspace UI.
  if (mode === 'authenticated' && user.mustChangePassword) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
        <ChangePasswordModal
          open={true}
          forced={true}
          onClose={() => {}}
        />
      </div>
    );
  }

  const data = ROLE_DASHBOARD_DATA[activeRole];
  const firstName = user.fullName.split(' ')[0] || user.fullName;

  const handleSelectNav = (id: string) => {
    setActiveNav(id);
    setMobileMenuOpen(false);
  };

  const handleSwitchRole = (role: typeof activeRole) => {
    setActiveRole(role);
    setActiveNav('home');
  };

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-slate-900">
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
            className="fixed inset-0 bg-slate-900/40"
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

      {/* Main Content + Right Rail */}
      <main className="min-w-0 flex-1 overflow-y-auto px-4 py-6 sm:px-7 lg:px-8">
        <div className="mx-auto flex max-w-[1340px] flex-col gap-6 xl:flex-row">
          {/* Center Column */}
          <div className="min-w-0 flex-1 space-y-6">
            {/* Top Greeting Row */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 md:hidden"
                  aria-label="Open menu"
                >
                  <Menu className="h-5 w-5" />
                </button>
                <h1 className="text-[22px] font-bold tracking-tight text-slate-900">
                  Welcome {firstName} <span aria-hidden="true">👋</span>
                </h1>
              </div>

              {/* Subtle mode indicator + sidebar toggle helper */}
              <div className="flex items-center gap-2">
                {mode === 'preview' ? (
                  <span className="rounded-full border border-blue-200 bg-blue-50/80 px-3 py-1 text-[11px] font-semibold text-blue-700">
                    {activeRole} • Interactive Preview
                  </span>
                ) : (
                  <span className="rounded-full border border-amber-200 bg-amber-50/90 px-3 py-1 text-[11px] font-semibold text-amber-800">
                    Auth live • Academic views use sample data
                  </span>
                )}
              </div>
            </div>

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

          {/* Right Rail */}
          <RightRail data={data} role={activeRole} onNavigate={handleSelectNav} />
        </div>
      </main>

      {/* Bottom-right Chatbot Toast + FAB */}
      <ChatbotWidget role={activeRole} />

      {/* Voluntary Password Change Modal */}
      <ChangePasswordModal
        open={changePwOpen}
        forced={false}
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
