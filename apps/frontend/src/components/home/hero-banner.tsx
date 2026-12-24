import Link from 'next/link';
import type { AuthUser } from '@smartdoc/types';
import { CreateAnnouncementLink } from '@/components/documents/create-announcement-link';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import styles from '@/styles/ncsa/theme.module.css';
import { HeroArtwork } from './hero-artwork';

export interface HeroBannerProps {
  user: AuthUser;
}

const creationSteps = ['เลือกเทมเพลต', 'กรอกข้อมูล', 'ตรวจทานและบันทึก'];

export function HeroBanner({ user }: HeroBannerProps) {
  return (
    <section
      aria-label="แบนเนอร์ยินดีต้อนรับ"
      className={cn(styles.hero, 'grid items-center gap-6 overflow-hidden rounded-3xl p-6 text-white sm:p-10 lg:grid-cols-[minmax(0,1fr)_20rem]')}
    >
      <div className="min-w-0">
        <h1 className="wrap-break-word text-3xl font-bold leading-tight sm:text-4xl">
          สวัสดี คุณ{user.fullName.split(' ')[0]} 
          <span className="mt-2 block text-lg font-medium text-sky-200 sm:text-2xl">
            วันนี้ต้องการสร้างเอกสารอะไร
          </span>
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-blue-100 sm:text-base">
          เริ่มต้นจากเอกสารเปล่าหรือเลือกเทมเพลตเอกสารราชการ พร้อมให้ AI ช่วยร่างเนื้อหา และตรวจทานด้วยตนเองก่อนนำไปใช้
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <CreateAnnouncementLink className="h-11 bg-white text-primary hover:bg-sky-100" />
          <Link
            href="/documents"
            className={cn(buttonVariants({ variant: 'outline' }), 'h-11 border-sky-200/60 bg-transparent text-white hover:bg-white/10 hover:text-white')}
          >
            ดูเอกสารของฉัน
          </Link>
        </div>

        <ol aria-label="ขั้นตอนการสร้างเอกสาร" className="mt-6 flex flex-wrap gap-x-4 gap-y-2 text-sm text-blue-100">
          {creationSteps.map((step, index) => (
            <li key={step} className="flex items-center gap-2">
              <span className="grid size-5 place-items-center rounded-full bg-white/15 text-xs" aria-hidden="true">
                {index + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
      </div>
      <div className="hidden lg:block"><HeroArtwork /></div>
    </section>
  );
}
