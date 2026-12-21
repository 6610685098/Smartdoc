'use client';

import React from 'react';
import { ncsaTheme } from '@/styles/ncsa/theme';
import { AuthBrandingPanel } from './auth-branding-panel';

interface AuthLayoutProps {
  children: React.ReactNode;
}

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div
      className={`min-h-screen flex items-center justify-center p-4 sm:p-6 lg:p-8 bg-background text-foreground ${ncsaTheme}`}
      style={{
        backgroundImage:
          'radial-gradient(1200px 600px at 85% -10%, rgba(200, 234, 251, 0.45), transparent 60%), radial-gradient(900px 500px at -10% 110%, rgba(191, 227, 249, 0.45), transparent 60%)',
      }}
    >
      <div className="w-full max-w-4xl lg:max-w-5xl bg-card rounded-3xl border border-border shadow-[0_8px_30px_rgba(18,59,122,0.08)] overflow-hidden grid grid-cols-1 md:grid-cols-2">
        <AuthBrandingPanel />
        <section className="flex flex-col justify-center p-6 sm:p-10 lg:p-12 bg-card">
          {children}
        </section>
      </div>
    </div>
  );
}
