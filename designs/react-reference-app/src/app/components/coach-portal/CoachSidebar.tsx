import { Link, useLocation } from 'react-router';
import {
  LayoutDashboard,
  Users,
  CalendarDays,
  Settings,
  Menu,
  X,
  Dumbbell,
  MessageSquare,
  Activity,
  Utensils,
  Video,
  TicketPercent,
} from 'lucide-react';
import { useState, type ReactNode, type RefObject } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { NotificationBell } from '../NotificationBell';
import { NavigationCount, NavigationCountLabel } from '../NavigationCount';
import { navigationLinkSlug } from '../navigation-link-slug';
import { useCheckins } from '../../context/CheckinContext';
import { useCoachProfile } from '../../context/CoachProfileContext';
import { NavigationDialog } from '../ui/navigation-dialog';
import { buttonVariants } from '../ui/button';
import { useAppState } from '../../context/AppContext';

const LINKS = [
  { name: 'Dashboard', href: '/coach', icon: LayoutDashboard },
  { name: 'Training', href: '/coach/training', icon: Activity },
  { name: 'Nutrition', href: '/coach/nutrition', icon: Utensils },
  {
    name: 'Messages',
    href: '/coach/messages',
    icon: MessageSquare,
    postMvp: true,
  },
  { name: 'Clients', href: '/coach/clients', icon: Users },
  { name: 'Check-ins', href: '/coach/checkins', icon: CalendarDays },
  { name: 'Assessment calls', href: '/coach/assessment-calls', icon: Video },
  { name: 'Promos', href: '/coach/promos', icon: TicketPercent },
  { name: 'Settings', href: '/coach/settings', icon: Settings },
];

function CoachIdentityLink({ coachAvatarUrl }: { coachAvatarUrl?: string }) {
  return (
    <Link
      to="/coach/profile"
      className="flex items-center gap-3 min-w-0 rounded-control hover:opacity-80 transition-opacity"
    >
      {coachAvatarUrl ? (
        <img
          src={coachAvatarUrl}
          alt=""
          className="w-10 h-10 rounded-compact object-cover shrink-0 shadow-md border border-border-subtle"
        />
      ) : (
        <div
          className="w-10 h-10 rounded-compact bg-text-primary text-white flex items-center justify-center shrink-0 shadow-md"
          data-parity="sidebar-brand-mark"
        >
          <Dumbbell size={20} className="transform -rotate-45" />
        </div>
      )}
      <div className="min-w-0" data-parity="sidebar-brand-name">
        <p className="font-serif font-semibold text-lg text-text-primary">
          Evoa
        </p>
        <p className="text-micro uppercase tracking-widest text-primary font-bold">
          Coach Portal
        </p>
      </div>
    </Link>
  );
}

const SidebarSurface = ({ children, ...attributes }: { children: ReactNode; 'data-parity'?: string }) => (
  <div className="flex flex-col h-full bg-white text-text-primary border-r border-stroke-faint" {...attributes}>
    {children}
  </div>
);

interface SidebarNavigationProps {
  firstLinkRef?: RefObject<HTMLAnchorElement>;
  links: (typeof LINKS)[number][];
  onNavigate?: () => void;
  pathname: string;
  pendingCheckins?: number;
}

const SidebarNavigation = ({
  firstLinkRef,
  links,
  onNavigate,
  pathname,
  pendingCheckins = 0,
}: SidebarNavigationProps) => (
  <nav
    aria-label="Coach portal navigation"
    className="flex flex-1 flex-col gap-1 px-4 py-2 overflow-y-auto"
  >
    {links.map((link, linkIndex) => {
      const Icon = link.icon;
      const isActive =
        pathname === link.href ||
        (link.href !== '/coach' && pathname.startsWith(link.href));

      return (
        <Link
          key={link.name}
          to={link.href}
          aria-current={isActive ? 'page' : undefined}
          onClick={onNavigate}
          ref={linkIndex === 0 ? firstLinkRef : undefined}
          data-parity={`link-${navigationLinkSlug(link.name)}`}
          className={`flex items-center gap-4 px-4 py-3.5 rounded-card transition-all ${
            isActive
              ? 'bg-primary-soft text-primary'
              : 'text-text-secondary hover:bg-accent hover:text-accent-foreground'
          }`}
        >
          <Icon size={18} strokeWidth={isActive ? 2.5 : 2} />
          <span className="text-sm font-medium">{link.name}</span>
          {link.name === 'Check-ins' && pendingCheckins > 0 && (
            <>
              <NavigationCountLabel count={pendingCheckins} />
              <NavigationCount className="ml-auto" count={pendingCheckins} />
            </>
          )}
        </Link>
      );
    })}
  </nav>
);

const CoachPortalDrawer = ({
  firstLinkRef,
  links,
  onNavigate,
  pathname,
  pendingCheckins,
}: SidebarNavigationProps) => {
  const prefersReducedMotion = useReducedMotion() ?? false;

  return (
    <motion.div
      className="absolute top-16 left-0 bottom-0 w-64 shadow-floating"
      data-parity="drawer-panel"
      transition={
        prefersReducedMotion
          ? { duration: 0 }
          : { type: 'spring', damping: 25, stiffness: 200 }
      }
      variants={{ closed: { x: '-100%' }, open: { x: 0 } }}
    >
      <SidebarSurface data-parity="drawer-body">
        <SidebarNavigation
          firstLinkRef={firstLinkRef}
          links={links}
          onNavigate={onNavigate}
          pathname={pathname}
          pendingCheckins={pendingCheckins}
        />
      </SidebarSurface>
    </motion.div>
  );
};

interface DesktopSidebarProps {
  actions?: ReactNode;
  brand: ReactNode;
  links: (typeof LINKS)[number][];
  pathname: string;
  pendingCheckins?: number;
}

const DesktopSidebar = ({
  actions,
  brand,
  links,
  pathname,
  pendingCheckins = 0,
}: DesktopSidebarProps) => (
  <SidebarSurface>
    <div
      className="p-6 mb-4 px-3 border-b border-stroke-quiet rounded-field flex items-center justify-between"
      data-parity="sidebar-header"
    >
      {brand}
      {actions}
    </div>

    <SidebarNavigation
      links={links}
      pathname={pathname}
      pendingCheckins={pendingCheckins}
    />
  </SidebarSurface>
);

export function CoachSidebar() {
  const location = useLocation();
  const prefersReducedMotion = useReducedMotion() ?? false;
  const { getCheckinsAwaiting } = useCheckins();
  const { coachProfile } = useCoachProfile();
  const { appState } = useAppState();
  const links = LINKS.filter(
    (link) => !('postMvp' in link) || appState.prototypeMode === 'post-mvp',
  );
  const pendingCount = getCheckinsAwaiting('coach').length;
  const coachAvatarUrl = coachProfile.avatarUrl;
  const [isTopBarNotificationsOpen, setIsTopBarNotificationsOpen] =
    useState(false);

  return (
    <>
      <NavigationDialog
        closeMenuIcon={<X className="size-6" />}
        contentClassName="lg:hidden fixed inset-0 z-40 outline-none"
        menuButtonClassName={buttonVariants({
          variant: 'ghost-muted',
          size: 'icon-sm',
          className: 'relative z-[60] -mr-2',
        })}
        openMenuIcon={<Menu className="size-6" />}
        renderTopBar={(topBar) => (
          <header aria-label="Coach portal top bar" className="lg:hidden fixed top-0 left-0 right-0 h-16 bg-surface-base text-text-primary border-b border-border-subtle rounded-field flex items-center justify-between px-6 z-50 shadow-card">
            <Link
              to="/coach/profile"
              className="flex items-center gap-3 min-w-0 hover:opacity-80 transition-opacity"
            >
              {coachAvatarUrl ? (
                <img
                  src={coachAvatarUrl}
                  alt=""
                  className="w-8 h-8 rounded-compact object-cover shrink-0 border border-border-subtle"
                />
              ) : (
                <div
                  className="w-8 h-8 rounded-compact bg-text-primary text-white flex items-center justify-center shrink-0"
                  data-parity="top-bar-brand-mark"
                >
                  <Dumbbell size={16} className="transform -rotate-45" />
                </div>
              )}
              <span className="text-sm font-medium">Coach Portal</span>
            </Link>
            <div className="flex items-center gap-4">
              {topBar.actions}
              {topBar.menuButton}
            </div>
          </header>
        )}
        title="Coach portal mobile navigation"
        topBarActions={
          <div className="contents" data-parity="notification-bell">
            <NotificationBell
              onOpenChange={setIsTopBarNotificationsOpen}
              open={isTopBarNotificationsOpen}
            />
          </div>
        }
      >
        {(menu) => (
          <>
            <motion.div
              className="pointer-events-none absolute inset-0 bg-overlay-soft backdrop-blur-sm"
              data-parity="drawer-backdrop"
              transition={prefersReducedMotion ? { duration: 0 } : undefined}
              variants={{ closed: { opacity: 0 }, open: { opacity: 1 } }}
            />
            <CoachPortalDrawer
              firstLinkRef={menu.firstLinkRef}
              links={links}
              onNavigate={menu.close}
              pathname={location.pathname}
              pendingCheckins={pendingCount}
            />
          </>
        )}
      </NavigationDialog>

      {/* Desktop Sidebar */}
      <aside
        aria-label="Coach portal sidebar"
        className="hidden lg:block fixed top-0 left-0 bottom-0 w-64 bg-surface-base z-50"
      >
        <DesktopSidebar
          actions={
            <div className="contents" data-parity="notification-bell">
              <NotificationBell align="start" />
            </div>
          }
          brand={<CoachIdentityLink coachAvatarUrl={coachAvatarUrl} />}
          links={links}
          pathname={location.pathname}
          pendingCheckins={pendingCount}
        />
      </aside>
    </>
  );
}
