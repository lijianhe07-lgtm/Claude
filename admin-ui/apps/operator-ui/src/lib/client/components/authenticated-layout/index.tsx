// SPDX-FileCopyrightText: 2025 Contributors to the CitrineOS Project
//
// SPDX-License-Identifier: Apache-2.0
'use client';

import React, { useEffect, useState } from 'react';
import {
  MainMenu,
  MenuSection,
  SIDEBAR_NARROW_QUERY,
} from '@lib/client/components/main-menu/main-menu';
import { cn } from '@lib/utils/cn';
import { ConnectionModal } from '@lib/client/components/modals/shared/connection-modal/connection-modal';
import AppModal from '@lib/client/components/modals';
import { useIsAuthenticated, useTranslate, useGetIdentity } from '@refinedev/core';
import { usePathname, useRouter } from 'next/navigation';
import type { KeycloakUserIdentity } from '@lib/providers/auth-provider/keycloak-auth-provider';
import { Loader2 } from 'lucide-react';
import { heading2Style } from '@lib/client/styles/page';
import { HeaderBanner } from '@lib/client/components/ui/header-banner';
import { signOut } from 'next-auth/react';
import { MgSessionProvider, SECTION_PERM, useMgSession } from '@lib/client/mg/session';

/**
 * Keeps an account out of the pages it has no permission for (the menu hides them, this covers typed URLs).
 * The data itself is protected on the server; this only avoids showing an empty or broken page.
 */
function MgRouteGuard({ section, children }: { section: string; children: React.ReactNode }) {
  const { me, loading, error, can, landing } = useMgSession();
  const router = useRouter();
  const guarded = section in SECTION_PERM;
  const allowed = !guarded || can(section);
  useEffect(() => {
    if (error === 'account_disabled') signOut({ callbackUrl: '/login' });
    else if (!loading && me && !allowed) router.replace(landing());
  }, [error, loading, me, allowed, landing, router]);
  if (error === 'account_disabled' || (guarded && (loading || (me && !allowed)))) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    );
  }
  return <>{children}</>;
}

type AuthenticatedLayoutProps = {
  children: React.ReactNode;
  authKey: string;
  fallback?: React.ReactNode;
};

export default function AuthenticatedLayout({
  children,
  authKey,
  fallback,
}: AuthenticatedLayoutProps) {
  const pathname = usePathname();
  const router = useRouter();
  const translate = useTranslate();
  const [showFirstLoginModal, setShowFirstLoginModal] = useState(false);
  // The sidebar is expanded by default on every visit (the state is deliberately not persisted).
  // Only narrow screens start collapsed, because there the expanded sidebar covers the page.
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  useEffect(() => {
    if (window.matchMedia(SIDEBAR_NARROW_QUERY).matches) setSidebarCollapsed(true);
  }, []);

  const { data, isLoading } = useIsAuthenticated();
  const { data: identity } = useGetIdentity<KeycloakUserIdentity>();

  // First login detection logic
  useEffect(() => {
    if (data?.authenticated && identity?.id) {
      const firstLoginKey = `firstLoginHelp:${identity.id}`;
      const hasSeenFirstLoginModal = localStorage.getItem(firstLoginKey);

      if (!hasSeenFirstLoginModal) {
        setShowFirstLoginModal(true);
        localStorage.setItem(firstLoginKey, 'true');
      }
    }
  }, [data, identity]);

  const handleFirstLoginModalClose = () => {
    setShowFirstLoginModal(false);
  };

  useEffect(() => {
    if (!isLoading && data?.authenticated === false) {
      console.log('Redirecting to login...');
      router.push('/login');
    }
  }, [isLoading, data, router]);

  // Determine active section from pathname
  const activeSection = pathname?.split('/')[1] || 'overview';

  // Determine route class name
  const routeClassName = pathname?.replace(/\//g, '-').substring(1) || 'root';

  // Show loading state
  if (isLoading) {
    return (
      fallback || (
        <div className="flex min-h-screen items-center justify-center">
          <div className="flex items-center gap-2 text-center">
            <h2 className={heading2Style}>{translate('pages.checkingAuth')}</h2>
            <Loader2 className="size-8 animate-spin text-primary" />
          </div>
        </div>
      )
    );
  }

  // Show loading while redirecting
  if (!data?.authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="flex items-center gap-2 text-center">
          <h2 className={heading2Style}>{translate('pages.redirectingToLogin')}</h2>
          <Loader2 className="size-8 animate-spin text-primary" />
        </div>
      </div>
    );
  }

  return (
    <MgSessionProvider>
      <div className="relative">
        <div
          className={cn(
            'min-h-screen ml-20 transition-[margin] duration-300 bg-cover bg-[url(/gradient.svg)] dark:bg-[url(/gradient-dark.svg)]',
            !sidebarCollapsed && 'lg:ml-[272px]',
          )}
        >
          <MainMenu
            activeSection={activeSection as MenuSection}
            collapsed={sidebarCollapsed}
            onCollapsedChange={setSidebarCollapsed}
          />
          <div className="flex flex-col min-w-0">
            <AppModal />
            <main className={`content-container ${routeClassName}`}>
              <div className="content-outer-wrap">
                <div className="content-inner-wrap">
                  <>
                    <HeaderBanner />
                    <MgRouteGuard section={activeSection}>{children}</MgRouteGuard>
                  </>
                </div>
              </div>
            </main>
          </div>
        </div>
        <ConnectionModal
          open={showFirstLoginModal}
          onClose={handleFirstLoginModalClose}
          isFirstLogin={true}
        />
      </div>
    </MgSessionProvider>
  );
}
