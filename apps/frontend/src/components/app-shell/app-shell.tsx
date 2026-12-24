'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Home, FileText, LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { CreateAnnouncementLink } from '@/components/documents/create-announcement-link';
import { ncsaTheme } from '@/styles/ncsa/theme';

export interface AppShellProps {
  children: React.ReactNode;
  active: 'home' | 'documents';
  title?: string;
  breadcrumb?: React.ReactNode;
  layout?: 'default' | 'editor';
  editorControls?: React.ReactNode;
  onEditorExit?: (leave: () => void) => boolean;
  editorExitPending?: boolean;
}

export function AppShell({
  children,
  active,
  title,
  breadcrumb,
  layout = 'default',
  editorControls,
  onEditorExit,
  editorExitPending,
}: AppShellProps) {
  const { user, logout, isLoading } = useAuth();
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const navigation = useRef<HTMLDialogElement>(null);
  const isHome = active === 'home' && layout === 'default';
  const hasMobileMenu = isHome || layout === 'editor';

  useEffect(() => {
    if (!hasMobileMenu) return;
    const desktop = window.matchMedia('(min-width: 48rem)');
    const closeOnDesktop = () => { if (desktop.matches) navigation.current?.close(); };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, [hasMobileMenu]);

  useEffect(() => {
    if (editorExitPending) navigation.current?.close();
  }, [editorExitPending]);

  const handleLogout = async () => {
    try {
      setIsLoggingOut(true);
      await logout('/login');
    } catch (err) {
      console.error('Logout error:', err);
    } finally {
      setIsLoggingOut(false);
    }
  };

  const userInitial = user?.fullName ? user.fullName.trim().charAt(0) : 'U';
  const logoutLabel = isLoggingOut ? 'กำลังออก...' : 'ออกจากระบบ';

  function guardLink(href: string): React.ComponentProps<typeof Link>['onNavigate'] {
    return onEditorExit && ((event) => {
      if (onEditorExit(() => router.push(href))) event.preventDefault();
    });
  }

  function requestLogout() {
    if (!onEditorExit?.(() => void handleLogout())) void handleLogout();
  }

  const mobileMenuButton = (
    <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0 text-primary md:hidden"
      aria-label="เปิดเมนูหลัก" aria-haspopup="dialog" onClick={() => navigation.current?.showModal()}>
      <Menu className="size-4" aria-hidden="true" />
    </Button>
  );

  const sidebar = (
    <>
        {/* Brand Header */}
        <div className="flex h-16 shrink-0 items-center gap-3 border-b border-sidebar-border px-5">
          <Link href="/" onNavigate={guardLink('/')} className="flex items-center gap-2.5 transition-opacity hover:opacity-90">
            <Image src="/ncsa-logo.png" alt="NCSA" width={302} height={180} className="h-10 w-auto shrink-0" />
            <div className="flex flex-col leading-none">
              <span className="font-bold text-base tracking-tight text-[#26286f]">
                Smart<span className="text-[#db1f26]">doc</span>
              </span>
              <span className="text-[10px] text-muted-foreground font-medium mt-0.5">
                ระบบสารบรรณอัจฉริยะ
              </span>
            </div>
          </Link>
        </div>

        {/* Action & Navigation */}
        <div className="flex flex-1 flex-col gap-1 p-3 overflow-y-auto">
          <div className="mb-3 px-1">
            <CreateAnnouncementLink className="w-full justify-start gap-2.5" onNavigate={guardLink('/documents/new')} />
          </div>

          <nav className="flex flex-col gap-1" aria-label="แถบนำทาง">
            <Link
              href="/"
              onNavigate={guardLink('/')}
              aria-current={active === 'home' ? 'page' : undefined}
              className={cn(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors',
                active === 'home'
                  ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                  : 'text-foreground hover:bg-secondary hover:text-secondary-foreground'
              )}
            >
              <Home
                className={cn('h-4 w-4 shrink-0', active === 'home' ? 'text-accent' : 'text-muted-foreground')}
                aria-hidden="true"
              />
              <span>หน้าหลัก</span>
            </Link>

            <Link
              href="/documents"
              onNavigate={guardLink('/documents')}
              className={cn(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors',
                active === 'documents'
                  ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                  : 'text-foreground hover:bg-secondary hover:text-secondary-foreground'
              )}
            >
              <FileText
                className={cn('h-4 w-4 shrink-0', active === 'documents' ? 'text-accent' : 'text-muted-foreground')}
                aria-hidden="true"
              />
              <span>เอกสารของฉัน</span>
            </Link>
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="border-t border-sidebar-border p-4 text-xs text-muted-foreground leading-relaxed">
          <p className="font-medium text-foreground/80 mb-0.5">ระเบียบสารบรรณ AI</p>
          <p className="text-[11px]">AI ช่วยร่างได้ แต่ต้องตรวจทานก่อนใช้งานทุกครั้ง</p>
        </div>
    </>
  );

  return (
    <div className={cn('flex w-full overflow-hidden bg-background', hasMobileMenu ? 'h-dvh' : 'h-screen',
      ncsaTheme, 'text-foreground')}>
      <aside className={cn('w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground',
        hasMobileMenu ? 'hidden md:flex' : 'flex')} aria-label="เมนูหลัก">
        {sidebar}
      </aside>
      {hasMobileMenu && (
        <dialog ref={navigation} aria-label="เมนูหลัก"
          className="fixed inset-y-0 left-0 right-auto m-0 h-dvh max-h-none w-64 max-w-[85vw] border-r border-sidebar-border bg-sidebar text-sidebar-foreground shadow-xl backdrop:bg-foreground/30">
          <div className="flex h-full flex-col" onClick={(event) => {
            if (event.target instanceof Element && event.target.closest('a')) navigation.current?.close();
          }}>
            <div className="flex shrink-0 justify-end border-b border-sidebar-border px-2 py-1">
              <Button type="button" variant="ghost" size="icon" aria-label="ปิดเมนูหลัก" onClick={() => navigation.current?.close()}>
                <X className="size-4" aria-hidden="true" />
              </Button>
            </div>
            {sidebar}
          </div>
        </dialog>
      )}

      {/* Main Container */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Header */}
        {layout === 'editor' ? (
          <header className="relative z-10 flex min-h-12 shrink-0 flex-wrap items-center gap-x-2 gap-y-1 bg-muted px-2 py-1.5 sm:px-4 lg:flex-nowrap">
            {mobileMenuButton}
            <Link href="/documents" onNavigate={guardLink('/documents')} aria-label="กลับไปเอกสารของฉัน" title="กลับไปเอกสารของฉัน"
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-primary hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
              <ArrowLeft className="size-4" aria-hidden="true" />
            </Link>
            {editorControls}
            {onEditorExit && (
              <Button type="button" variant="ghost" size="icon" onClick={requestLogout}
                disabled={isLoggingOut || isLoading} aria-label={logoutLabel} title={logoutLabel}
                className="size-8 shrink-0 text-muted-foreground">
                <LogOut className="size-4" aria-hidden="true" />
              </Button>
            )}
          </header>
        ) : (
          <header className={cn('z-10 flex h-16 shrink-0 items-center justify-between border-b border-border bg-card/80 px-6 backdrop-blur-xs',
            isHome && 'gap-3 bg-card px-4 sm:px-6')}>
            {/* Breadcrumb or Title */}
            <div className="flex min-w-0 flex-1 items-center gap-2">
              {isHome && mobileMenuButton}
              {breadcrumb ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground font-medium">
                  {breadcrumb}
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-base font-bold text-foreground">
                    {title ?? (active === 'home' ? 'หน้าหลัก' : 'เอกสารของฉัน')}
                  </span>
                </div>
              )}
            </div>

            {/* User Account Bar & Logout */}
            <div className={cn('flex shrink-0 items-center gap-4', isHome && 'gap-3')}>
              {user && (
                <div className="flex items-center gap-3">
                  <div className="hidden sm:flex flex-col text-right leading-tight">
                    <span className="text-sm font-bold text-foreground">{user.fullName}</span>
                    <span className="text-xs text-muted-foreground">{user.email}</span>
                  </div>
                  <div
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground font-bold text-sm shadow-2xs"
                    aria-hidden="true"
                  >
                    {userInitial}
                  </div>
                </div>
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={requestLogout}
                disabled={isLoggingOut || isLoading}
                className="gap-1.5 border-border hover:bg-destructive-soft hover:text-destructive hover:border-destructive/30 transition-colors"
                aria-label={logoutLabel}
                title={logoutLabel}
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className={isHome ? 'hidden sm:inline' : undefined}>{isLoggingOut ? 'กำลังออก...' : 'ออกจากระบบ'}</span>
              </Button>
            </div>
          </header>
        )}

        {/* Page Content */}
        {/* Keep the DOCX editor's layers below the workspace header and its dropdowns. */}
        <main className={cn('min-h-0 min-w-0 flex-1', layout === 'editor'
          ? editorControls ? 'isolate overflow-hidden' : 'overflow-y-auto p-3 sm:p-4'
          : isHome ? 'overflow-y-auto px-4 pb-6 pt-5 sm:px-6 lg:px-8 lg:pt-8' : 'overflow-y-auto p-6 lg:p-8')}>
          <div className={layout === 'editor' ? 'h-full' : 'mx-auto max-w-6xl'}>{children}</div>
        </main>
      </div>
    </div>
  );
}
