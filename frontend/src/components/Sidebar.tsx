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
import { ENABLE_PREVIEW } from '../context/AuthContext';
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
      className={`relative z-30 flex h-screen shrink-0 flex-col border-r border-slate-200 bg-white transition-all duration-200 ${
        expanded ? 'w-[252px]' : 'w-[68px]'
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
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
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
            className="mx-auto flex h-9 w-10 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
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
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search"
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/60 pl-9 pr-3 text-sm text-slate-700 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={onToggleExpand}
            className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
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
            <div key={section.id} className={idx > 0 ? 'border-t border-slate-100 pt-3' : ''}>
              {expanded && section.title && (
                <button
                  type="button"
                  onClick={() => section.collapsible && toggleSection(section.id)}
                  className="mb-1.5 flex w-full items-center justify-between px-2.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-600"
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
                        className={`group relative flex w-full items-center rounded-xl text-left text-[13.5px] transition-all ${
                          expanded ? 'gap-3 px-3 py-2' : 'mx-auto h-10 w-10 justify-center'
                        } ${
                          isActive
                            ? 'bg-[#EFF6FF] font-semibold text-[#1D4ED8] ring-1 ring-blue-100'
                            : 'font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                        }`}
                      >
                        <Icon
                          className={`h-[18px] w-[18px] shrink-0 ${
                            isActive
                              ? 'text-[#1D4ED8]'
                              : 'text-slate-500 group-hover:text-slate-700'
                          }`}
                        />

                        {expanded && (
                          <>
                            <span className="flex-1 truncate">{item.label}</span>
                            {item.badge && item.badgeVariant === 'count' && (
                              <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-bold text-white">
                                {item.badge}
                              </span>
                            )}
                            {item.badge && item.badgeVariant === 'new' && (
                              <span className="rounded-full border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-rose-500">
                                {item.badge}
                              </span>
                            )}
                            {item.badge && item.badgeVariant === 'live' && (
                              <span className="rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[9.5px] font-bold leading-none text-rose-600">
                                {item.badge}
                              </span>
                            )}
                            {item.external && (
                              <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                            )}
                          </>
                        )}

                        {!expanded && item.badge && item.badgeVariant === 'count' && (
                          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-blue-600 px-1 text-[9.5px] font-bold text-white ring-2 ring-white">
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
      <div className="relative border-t border-slate-200 p-2.5">
        {profileMenuOpen && (
          <div className="absolute bottom-[68px] left-2.5 z-50 w-64 rounded-2xl border border-slate-200 bg-white p-3 shadow-float">
            <div className="border-b border-slate-100 pb-2.5">
              <div className="text-xs font-semibold text-slate-900">{user.fullName}</div>
              <div className="truncate text-[11px] text-slate-500">{user.email}</div>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {user.roles.map((r) => (
                  <span
                    key={r}
                    className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700"
                  >
                    {r}
                  </span>
                ))}
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                  {mode === 'authenticated' ? 'Live Auth' : 'Stage 3 Preview'}
                </span>
              </div>
            </div>

            {((mode === 'preview' && ENABLE_PREVIEW) || user.roles.length > 1) && (
              <div className="border-b border-slate-100 py-2">
                <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {mode === 'preview' && ENABLE_PREVIEW ? 'Preview Role Workspace' : 'Switch Active Role'}
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {(mode === 'preview' && ENABLE_PREVIEW ? ALL_ROLES : user.roles).map((role) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => {
                        onSwitchRole(role);
                        setProfileMenuOpen(false);
                      }}
                      className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${
                        activeRole === role
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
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
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <KeyRound className="h-3.5 w-3.5 text-slate-500" />
                  Change Password
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  onSignOut();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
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
          className={`flex w-full items-center rounded-xl p-1.5 transition-colors hover:bg-slate-50 ${
            expanded ? 'gap-2.5' : 'justify-center'
          }`}
          title={user.fullName}
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-xs font-bold text-white shadow-sm">
            {initials || 'CX'}
          </div>
          {expanded && (
            <>
              <div className="min-w-0 flex-1 text-left">
                <div className="truncate text-[13px] font-semibold text-slate-900">
                  {user.fullName}
                </div>
                <div className="truncate text-[11px] text-slate-500">{roleSubtitle}</div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
