'use client';

import React from 'react';
import Image from 'next/image';
import styles from '@/styles/ncsa/theme.module.css';

export function AuthBrandingPanel() {
  return (
    <>
      {/* Desktop & Tablet Left Hero Section */}
      <section
        className={`relative hidden md:flex flex-col justify-between p-8 lg:p-10 overflow-hidden select-none ${styles.hero}`}
      >
        {/* Background Dot Pattern */}
        <div
          className="absolute inset-0 opacity-40 pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(circle, rgba(186, 230, 253, 0.3) 1.5px, transparent 1.6px)',
            backgroundSize: '22px 22px',
          }}
          aria-hidden="true"
        />

        {/* Decorative Translucent Rings */}
        <div
          className="absolute -right-20 -top-20 w-80 h-80 rounded-full border-[32px] border-white/35 pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute -left-16 -bottom-16 w-60 h-60 rounded-full border-[24px] border-white/20 pointer-events-none"
          aria-hidden="true"
        />

        <Image
          src="/ncsa-logo.png"
          alt="NCSA"
          width={302}
          height={180}
          className="relative z-10 h-20 w-auto self-start rounded-xl bg-card p-2 lg:h-24"
        />

        {/* 3D Illustration Asset */}
        <div className="relative z-10 flex justify-center items-center py-4 my-auto">
          <Image
            src="/ai-document.png"
            alt="NCSA Smartdoc AI Document"
            width={1024}
            height={1024}
            priority
            unoptimized
            className="w-56 sm:w-64 lg:w-72 h-auto object-contain select-none"
          />
        </div>

        {/* Welcome Text */}
        <div className="relative z-10">
          <h1 className="text-2xl lg:text-3xl font-bold text-white tracking-tight">
            ยินดีต้อนรับ
          </h1>
          <p className="mt-1 text-sm lg:text-base font-semibold text-white">
            เข้าสู่ระบบเพื่อใช้งาน NCSA Smartdoc
          </p>
          <p className="mt-2 text-xs lg:text-sm text-sky-100">
            Smart Back Office สำหรับงานเอกสาร
          </p>
        </div>
      </section>

      {/* Mobile Header Branding (visible only on small screens) */}
      <div
        className={`md:hidden flex flex-col items-center text-center p-6 relative overflow-hidden select-none ${styles.hero}`}
      >
        <div
          className="absolute inset-0 opacity-40 pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(circle, rgba(186, 230, 253, 0.3) 1.5px, transparent 1.6px)',
            backgroundSize: '22px 22px',
          }}
          aria-hidden="true"
        />
        <div className="relative z-10 flex flex-col leading-none">
          <span className="text-4xl font-bold tracking-tight text-white">NCSA</span>
          <span className="text-2xl font-bold text-sky-200 -mt-1">Smartdoc</span>
        </div>
        <div className="relative z-10 my-3">
          <Image
            src="/ai-document.png"
            alt="NCSA Smartdoc AI Document"
            width={1024}
            height={1024}
            priority
            unoptimized
            className="w-36 h-auto object-contain select-none"
          />
        </div>
        <p className="relative z-10 text-xs font-semibold text-white">
          Smart Back Office สำหรับงานเอกสาร
        </p>
      </div>
    </>
  );
}
