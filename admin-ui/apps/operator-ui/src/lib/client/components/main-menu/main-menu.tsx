// SPDX-FileCopyrightText: 2025 Contributors to the CitrineOS Project
//
// SPDX-License-Identifier: Apache-2.0
'use client';

import { Logo } from '@lib/client/components/title';
import { cn } from '@lib/utils/cn';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Clipboard,
  EvCharger,
  HelpCircle,
  History,
  CircleFadingArrowUp,
  Link2,
  ScanBarcode,
  Smartphone,
  Factory,
  Home,
  KeyRound,
  LayoutGrid,
  PlugZap,
  UserCog,
  MapPin,
  MapPinned,
  Receipt,
  TriangleAlert,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@lib/client/components/ui/button';
import { sidebarIconSize } from '@lib/client/styles/icon';
import { ThemeToggle } from '@lib/client/components/theme-toggle';
import { LocaleSwitcher } from '@lib/client/components/locale-switcher';
import { ConnectionModal } from '@lib/client/components/modals/shared/connection-modal/connection-modal';
import { LogoutButton } from '@lib/client/components/logout-button';
import { useTranslate } from '@refinedev/core';
import { ActionType, ResourceType } from '@lib/utils/access-types';
import { useCanAccessList } from '@lib/client/hooks/use-can-access-list';
import config from '@lib/utils/config';
import { useMgSession } from '@lib/client/mg/session';
import { AppSwitcher } from '@lib/client/mg/app-switcher';
import { ChangePasswordDialog } from '@lib/client/mg/change-password';

export enum MenuSection {
  OVERVIEW = 'overview',
  LOCATIONS = 'locations',
  CHARGING_STATIONS = 'charging-stations',
  NETWORK_ALERTS = 'network-alerts',
  AUTHORIZATIONS = 'authorizations',
  TRANSACTIONS = 'transactions',
  TARIFFS = 'tariffs',
  PARTNERS = 'partners',
  // ChargeMAX business pages (data from mg-app-api, see src/lib/client/pages/mg)
  SN = 'sn',
  BINDINGS = 'bindings',
  FIRMWARE = 'firmware',
  APP_USERS = 'app-users',
  OP_LOG = 'op-log',
  // Scoped charger list for customer (operator) accounts, and super-admin pages
  CHARGERS = 'chargers',
  INSTALL_MAP = 'install-map',
  FACTORY = 'factory',
  ACCOUNTS = 'accounts',
  APPS = 'apps',
}

export interface MainMenuProps {
  activeSection: MenuSection;
  /** Sidebar state is owned by the layout so the page content can make room for the expanded sidebar. */
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
}

/** Below this width the expanded sidebar overlays the page (and closes on an outside click) instead of pushing it. */
export const SIDEBAR_NARROW_QUERY = '(max-width: 1023px)';

interface MenuItem {
  key: string;
  label: string;
  icon: React.ReactNode;
  resource?: ResourceType;
  group: MenuGroup;
}

// Sidebar groups, in display order.
const MENU_GROUPS = [
  'monitoring',
  'devices',
  'chargemax',
  'business',
  'roaming',
  'system',
] as const;
type MenuGroup = (typeof MENU_GROUPS)[number];

export const MainMenu = ({ activeSection, collapsed, onCollapsedChange }: MainMenuProps) => {
  const setCollapsed = onCollapsedChange;
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const menuRef = useRef<HTMLElement>(null);
  const translate = useTranslate();
  const { me, app, can } = useMgSession();
  const [isPasswordOpen, setIsPasswordOpen] = useState(false);
  const brand = app && app.code !== 'chargemax' ? app : null;

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      // Wide screens: the sidebar stays open until the user collapses it. Narrow screens: it overlays the page, so close it.
      if (!window.matchMedia(SIDEBAR_NARROW_QUERY).matches) return;
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onCollapsedChange(true);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [onCollapsedChange]);

  const allMenuItems: MenuItem[] = [
    // Monitoring
    {
      key: `/${MenuSection.OVERVIEW}`,
      group: 'monitoring',
      label: translate('menu.overview'),
      icon: <Home className="size-5" />,
    },
    {
      key: `/${MenuSection.NETWORK_ALERTS}`,
      group: 'monitoring',
      label: translate('NetworkAlerts.NetworkAlerts'),
      icon: <TriangleAlert className="size-5" />,
    },
    {
      key: `/${MenuSection.TRANSACTIONS}`,
      group: 'monitoring',
      resource: ResourceType.TRANSACTIONS,
      label: translate('Transactions.Transactions'),
      icon: <ArrowLeftRight className="size-5" />,
    },
    // Devices
    {
      key: `/${MenuSection.CHARGING_STATIONS}`,
      group: 'devices',
      resource: ResourceType.CHARGING_STATIONS,
      label: translate('ChargingStations.ChargingStations'),
      icon: <EvCharger className="size-5" />,
    },
    {
      key: `/${MenuSection.LOCATIONS}`,
      group: 'devices',
      resource: ResourceType.LOCATIONS,
      label: translate('Locations.Locations'),
      icon: <MapPin className="size-5" />,
    },
    {
      key: `/${MenuSection.AUTHORIZATIONS}`,
      group: 'devices',
      resource: ResourceType.AUTHORIZATIONS,
      label: translate('Authorizations.Authorizations'),
      icon: <Clipboard className="size-5" />,
    },
    {
      key: `/${MenuSection.CHARGERS}`,
      group: 'devices',
      label: translate('MG.menu.chargers'),
      icon: <PlugZap className="size-5" />,
    },
    {
      key: `/${MenuSection.INSTALL_MAP}`,
      group: 'devices',
      label: translate('MG.menu.installMap'),
      icon: <MapPinned className="size-5" />,
    },
    // App business (ChargeMAX and white-label apps)
    {
      key: `/${MenuSection.SN}`,
      group: 'chargemax',
      label: translate('MG.menu.sn'),
      icon: <ScanBarcode className="size-5" />,
    },
    {
      key: `/${MenuSection.BINDINGS}`,
      group: 'chargemax',
      label: translate('MG.menu.bindings'),
      icon: <Link2 className="size-5" />,
    },
    {
      key: `/${MenuSection.FIRMWARE}`,
      group: 'chargemax',
      label: translate('MG.menu.firmware'),
      icon: <CircleFadingArrowUp className="size-5" />,
    },
    {
      key: `/${MenuSection.APP_USERS}`,
      group: 'chargemax',
      label: translate('MG.menu.appUsers'),
      icon: <Smartphone className="size-5" />,
    },
    {
      key: `/${MenuSection.OP_LOG}`,
      group: 'chargemax',
      label: translate('MG.menu.opLog'),
      icon: <History className="size-5" />,
    },
    {
      key: `/${MenuSection.FACTORY}`,
      group: 'chargemax',
      label: translate('MG.menu.factory'),
      icon: <Factory className="size-5" />,
    },
    // Business
    {
      key: `/${MenuSection.TARIFFS}`,
      group: 'business',
      resource: ResourceType.TARIFFS,
      label: translate('Tariffs.Tariffs'),
      icon: <Receipt className="size-5" />,
    },
    // Roaming (OCPI)
    {
      key: `/${MenuSection.PARTNERS}`,
      group: 'roaming',
      resource: ResourceType.PARTNERS,
      label: translate('TenantPartners.TenantPartners'),
      icon: <Users className="size-5" />,
    },
    // System (super admin only)
    {
      key: `/${MenuSection.ACCOUNTS}`,
      group: 'system',
      label: translate('MG.menu.accounts'),
      icon: <UserCog className="size-5" />,
    },
    {
      key: `/${MenuSection.APPS}`,
      group: 'system',
      label: translate('MG.menu.apps'),
      icon: <LayoutGrid className="size-5" />,
    },
  ].filter(
    (item) => !config.hiddenMenus.includes(item.key.slice(1)) && can(item.key.slice(1)),
  ) as MenuItem[];

  const coreAccess = useCanAccessList(allMenuItems, ActionType.LIST);
  // Accounts without the upstream pages never talk to the CitrineOS core, so its permission
  // list is neither needed nor (behind the production proxy) reachable for them.
  const scopedOnly = !!me && !me.perms.includes('full');
  const mainMenuItems = scopedOnly ? allMenuItems : coreAccess.items;
  const menuResolved = scopedOnly || coreAccess.isResolved;

  return (
    <>
      <aside
        className={cn(
          'fixed left-0 top-0 h-screen bg-card transition-all duration-300 z-40 flex flex-col shadow-md',
          collapsed ? 'w-20' : 'w-[272px]',
        )}
        ref={menuRef}
      >
        {/* Logo Section */}
        <div className="min-h-[84px] flex items-center justify-center px-4">
          <Logo collapsed={collapsed} brand={brand} />
        </div>
        {!collapsed && <AppSwitcher />}

        {/* Main Navigation */}
        {/* Scrolls when the window is very short, but never shows a scrollbar. */}
        <nav className="flex-1 min-h-0 overflow-y-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {menuResolved &&
            MENU_GROUPS.map((group, groupIndex) => {
              const groupItems = mainMenuItems.filter((item) => item.group === group);
              if (groupItems.length === 0) return null;
              return (
                <div key={group} className={cn(groupIndex > 0 && 'mt-2')}>
                  {collapsed ? (
                    groupIndex > 0 && <div className="mx-5 mb-3 border-t border-border" />
                  ) : (
                    <div className="px-6 pb-1 text-xs font-medium text-muted-foreground/70">
                      {translate(`menu.groups.${group}`)}
                    </div>
                  )}
                  <ul className="space-y-0.5 px-3">
                    {groupItems.map((item) => {
                      const isActive = `/${activeSection}` === item.key;
                      return (
                        <li key={item.key}>
                          <Link
                            href={item.key}
                            className={cn(
                              'flex items-center gap-3 px-3 py-2 rounded-md transition-colors text-sm',
                              'hover:bg-accent hover:text-accent-foreground',
                              isActive
                                ? 'bg-accent text-accent-foreground font-medium'
                                : 'text-muted-foreground',
                              collapsed && 'justify-center px-2',
                            )}
                            title={collapsed ? item.label : undefined}
                          >
                            <span className="shrink-0">{item.icon}</span>
                            {!collapsed && <span>{item.label}</span>}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
        </nav>

        {/* Bottom tools: small icon buttons in one row (stacked when the sidebar is collapsed) */}
        <div
          className={cn(
            'border-t border-border px-3 py-2 flex items-center justify-center gap-1',
            collapsed && 'flex-col',
          )}
        >
          <ThemeToggle expanded={false} compact />
          <LocaleSwitcher expanded={false} compact />
          <Button
            variant="ghost"
            size="icon"
            className="size-8 text-muted-foreground"
            onClick={() => setIsHelpOpen(true)}
            title={translate('menu.help')}
            aria-label={translate('menu.help')}
          >
            <HelpCircle className="size-4" />
          </Button>
          {me && me.account.id !== 'root' && (
            <Button
              variant="ghost"
              size="icon"
              className="size-8 text-muted-foreground"
              onClick={() => setIsPasswordOpen(true)}
              title={`${me.account.email} · ${translate('MG.account.changePassword')}`}
              aria-label={translate('MG.account.changePassword')}
            >
              <KeyRound className="size-4" />
            </Button>
          )}
          <LogoutButton expanded={false} compact />
        </div>

        {/* Collapse Toggle */}
        <Button
          variant="link"
          onClick={() => setCollapsed(!collapsed)}
          className="absolute top-0 right-0 transform translate-x-1/2 translate-y-[68px] size-8 bg-card text-accent-foreground border-transparent rounded-full shadow-md"
          aria-label={
            collapsed ? translate('menu.expandSidebar') : translate('menu.collapseSidebar')
          }
        >
          {collapsed ? (
            <ChevronRight className={sidebarIconSize} />
          ) : (
            <ChevronLeft className={sidebarIconSize} />
          )}
        </Button>
      </aside>
      <ConnectionModal open={isHelpOpen} onClose={() => setIsHelpOpen(false)} />
      <ChangePasswordDialog open={isPasswordOpen} onOpenChange={setIsPasswordOpen} />
    </>
  );
};
