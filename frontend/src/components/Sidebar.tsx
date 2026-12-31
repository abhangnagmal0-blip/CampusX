import { useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bell,
  BookOpen,
  Briefcase,
  Calendar,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Code2,
  ExternalLink,
  FileText,
  GitBranch,
  Home,
  KeyRound,
  LogOut,
  MessageSquare,
  Mic,
  PanelLeft,
  Radio,
  Search,
  ShieldCheck,
  Sparkles,
  Table2,
  Users,
} from 'lucide-react';
import type { NavItemConfig, NavSectionConfig } from '../data/stage3MockData';
import type { PublicUser, Role } from '../types/auth';
import { BrandLogo } from './BrandLogo';

interface SidebarProps {
  expanded: boolean;
  onToggleExpand: () => void;
  sections: NavSectionConfig[];
  activeNav: string;
  onSelectNav: (id: string) => void;
  user: PublicUser;
  activeRole: Role;
  roleSubtitle: string;
  mode: 'authenticated' | 'preview' | 'guest';
  onSwitchRole: (role: Role) => void;
  onOpenChangePassword: () => void;
  onSignOut: () => void;
}

const ICON_MAP: Record<NavItemConfig['icon'], React.ComponentType<{ className?: string }>> = {
  home: Home,
  journey: GitBranch,
  library: BookOpen,
  live: Radio,
  events: Calendar,
  ladder: Award,
  mic: Mic,
  resume: FileText,
  briefcase: Briefcase,
  playground: Code2,
  calendar: Calendar,
  doubts: MessageSquare,
  bell: Bell,
  rollcall: CheckSquare,
  marks: Table2,
  alerts: AlertTriangle,
  approvals: ShieldCheck,
  users: Users,
  shield: ShieldCheck,
  audit: Sparkles,
};

const ALL_ROLES: Role[] = ['STUDENT', 'TEACHER', 'HOD', 'ADMIN'];

export function Sidebar({
  expanded,
  onToggleExpand,
  sections,
  activeNav,
  onSelectNav,
  user,
  activeRole,
  roleSubtitle,
  mode,
  onSwitchRole,
  onOpenChangePassword,
  onSignOut,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const toggleSection = (id: string) => {
    setCollapsedSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const initials = user.fullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  const normalizedQuery = searchQuery.trim().toLowerCase();

  return (
    <aside
      aria-label="Primary workspace navigation"
      className={`relative z-30 flex h-screen shrink-0 flex-col border-r border-[#E7E2D8] bg-white transition-all duration-200 ${
        expanded ? 'w-[256px]' : 'w-[72px]'
      }`}
    >
      {/* Top logo + collapse toggle */}
      <div
        className={`flex h-16 items-center px-3.5 ${
          expanded ? 'justify-between' : 'justify-center'
        }`}
      >
        <button
          type="button"
          onClick={() => onSelectNav('home')}
          className="flex items-center focus:outline-none"
          title="CampusX Home"
        >
          <BrandLogo compact={!expanded} />
        </button>

        {expanded && (
          <button
            type="button"
            onClick={onToggleExpand}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#57534E] transition-colors hover:bg-[#EAE5DC] hover:text-[#1C1917]"
            title="Collapse sidebar"
          >
            <PanelLeft className="h-[18px] w-[18px]" />
          </button>
        )}
      </div>

      {/* Expand button at top when collapsed */}
      {!expanded && (
        <div className="px-3 pb-1.5">
          <button
            type="button"
            onClick={onToggleExpand}
            className="mx-auto flex h-9 w-10 items-center justify-center rounded-lg text-[#57534E] transition-colors hover:bg-[#EAE5DC] hover:text-[#1C1917]"
            title="Expand sidebar"
            aria-label="Expand sidebar"
          >
            <PanelLeft className="h-[18px] w-[18px]" />
          </button>
        </div>
      )}

      {/* Search bar (expanded) or search icon button (collapsed) */}
      <div className="px-3 pb-3">
        {expanded ? (
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search"
              className="h-9 w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] pl-9 pr-3 text-sm text-[#1C1917] placeholder:text-[#78716C]"
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={onToggleExpand}
            className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg text-[#57534E] transition-colors hover:bg-[#EAE5DC] hover:text-[#1C1917]"
            title="Expand sidebar & search"
          >
            <Search className="h-[18px] w-[18px]" />
          </button>
        )}
      </div>

      {/* Navigation groups */}
      <nav className="flex-1 space-y-3 overflow-y-auto px-2.5 pb-4">
        {sections.map((section, idx) => {
          const filteredItems = normalizedQuery
            ? section.items.filter((i) => i.label.toLowerCase().includes(normalizedQuery))
            : section.items;

          if (filteredItems.length === 0) return null;
          const isCollapsed = collapsedSections[section.id];

          return (
            <div key={section.id} className={idx > 0 ? 'border-t border-[#E7E2D8] pt-3' : ''}>
              {expanded && section.title && (
                <button
                  type="button"
                  onClick={() => section.collapsible && toggleSection(section.id)}
                  className="mb-1.5 flex w-full items-center justify-between px-2.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#78716C] hover:text-[#57534E]"
                >
                  <span>{section.title}</span>
                  {section.collapsible &&
                    (isCollapsed ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ))}
                </button>
              )}

              {(!isCollapsed || !expanded) && (
                <div className="space-y-1">
                  {filteredItems.map((item) => {
                    const Icon = ICON_MAP[item.icon];
                    const isActive = activeNav === item.id;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectNav(item.id)}
                        title={!expanded ? item.label : undefined}
                        className={`group relative flex w-full items-center rounded-lg text-left text-[13.5px] transition-colors ${
                          expanded ? 'gap-3 px-3 py-2' : 'mx-auto h-10 w-10 justify-center'
                        } ${
                          isActive
                            ? 'bg-[#E6F2EE] font-semibold text-[#1B5E4A] ring-1 ring-[#1B5E4A]/15'
                            : 'font-medium text-[#57534E] hover:bg-[#EAE5DC] hover:text-[#1C1917]'
                        }`}
                      >
                        <Icon
                          className={`h-[18px] w-[18px] shrink-0 ${
                            isActive
                              ? 'text-[#1B5E4A]'
                              : 'text-[#57534E] group-hover:text-[#1C1917]'
                          }`}
                        />

                        {expanded && (
                          <>
                            <span className="flex-1 truncate">{item.label}</span>
                            {item.badge && item.badgeVariant === 'count' && (
                              <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#C85A32] px-1 font-mono text-[10px] font-bold text-white">
                                {item.badge}
                              </span>
                            )}
                            {item.badge && item.badgeVariant === 'new' && (
                              <span className="rounded-full border border-[#C85A32]/25 bg-[#FAEDE8] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[#C85A32]">
                                {item.badge}
                              </span>
                            )}
                            {item.badge && item.badgeVariant === 'live' && (
                              <span className="rounded border border-[#BE123C]/25 bg-[#FFE4E6] px-1.5 py-0.5 text-[9.5px] font-bold leading-none text-[#BE123C]">
                                {item.badge}
                              </span>
                            )}
                            {item.external && (
                              <ExternalLink className="h-3.5 w-3.5 text-[#78716C]" />
                            )}
                          </>
                        )}

                        {!expanded && item.badge && item.badgeVariant === 'count' && (
                          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#C85A32] px-1 font-mono text-[9.5px] font-bold text-white ring-2 ring-white">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Bottom pinned profile card + popover */}
      <div className="relative border-t border-[#E7E2D8] p-2.5">
        {profileMenuOpen && (
          <div className="absolute bottom-[68px] left-2.5 z-50 w-64 rounded-xl border border-[#E7E2D8] bg-white p-3 shadow-float">
            <div className="border-b border-[#E7E2D8] pb-2.5">
              <div className="text-xs font-semibold text-[#1C1917]">{user.fullName}</div>
              <div className="truncate text-[11px] text-[#57534E]">{user.email}</div>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {user.roles.map((r) => (
                  <span
                    key={r}
                    className="rounded-full bg-[#E6F2EE] px-2 py-0.5 text-[10px] font-semibold text-[#1B5E4A]"
                  >
                    {r}
                  </span>
                ))}
                <span className="rounded-full bg-[#F2EFE9] px-2 py-0.5 text-[10px] font-medium text-[#57534E]">
                  {mode === 'authenticated' ? 'Live Auth' : 'Preview Mode'}
                </span>
              </div>
            </div>

            {(mode === 'preview' || user.roles.length > 1) && (
              <div className="border-b border-[#E7E2D8] py-2">
                <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#78716C]">
                  {mode === 'preview' ? 'Preview Role Workspace' : 'Switch Active Role'}
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {(mode === 'preview' ? ALL_ROLES : user.roles).map((role) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => {
                        onSwitchRole(role);
                        setProfileMenuOpen(false);
                      }}
                      className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${
                        activeRole === role
                          ? 'bg-[#1B5E4A] text-white'
                          : 'bg-[#F2EFE9] text-[#57534E] hover:bg-[#EAE5DC]'
                      }`}
                    >
                      {role}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-2 space-y-1">
              {mode === 'authenticated' && (
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    onOpenChangePassword();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#F2EFE9]"
                >
                  <KeyRound className="h-3.5 w-3.5 text-[#57534E]" />
                  Change Password
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  onSignOut();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#BE123C] hover:bg-[#FFE4E6]"
              >
                <LogOut className="h-3.5 w-3.5" />
                {mode === 'authenticated' ? 'Sign Out' : 'Exit Preview / Sign In'}
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => setProfileMenuOpen((v) => !v)}
          className={`flex w-full items-center rounded-lg p-1.5 transition-colors hover:bg-[#EAE5DC] ${
            expanded ? 'gap-2.5' : 'justify-center'
          }`}
          title={user.fullName}
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1B5E4A] text-xs font-bold text-[#FAF8F5] shadow-card">
            {initials || 'CX'}
          </div>
          {expanded && (
            <>
              <div className="min-w-0 flex-1 text-left">
                <div className="truncate text-[13px] font-semibold text-[#1C1917]">
                  {user.fullName}
                </div>
                <div className="truncate text-[11px] text-[#57534E]">{roleSubtitle}</div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#78716C]" />
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
