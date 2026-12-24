'use client';

import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import Image from 'next/image';
import { Headset, LogOut, Settings, UserRound, X } from 'lucide-react';
import type { AuthUser } from '@smartdoc/types';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const accountTabs = [
  { id: 'profile', label: 'โปรไฟล์', icon: UserRound },
  { id: 'settings', label: 'ตั้งค่า', icon: Settings },
] as const;

type AccountTab = (typeof accountTabs)[number]['id'];

type AccountMenuProps = {
  user: AuthUser;
  compact: boolean;
  isLoggingOut: boolean;
  onLogout: () => void;
};

export function AccountMenu({ user, compact, isLoggingOut, onLogout }: AccountMenuProps) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const popover = useRef<HTMLDialogElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<AccountTab | 'help'>('profile');
  const [failedAvatar, setFailedAvatar] = useState<string>();

  function positionMenu(menu: HTMLDialogElement) {
    const anchor = trigger.current?.getBoundingClientRect();
    if (!anchor) return;
    menu.style.setProperty('position-area', 'none');
    menu.style.top = `${anchor.bottom}px`;
    menu.style.right = `${window.innerWidth - anchor.right}px`;
  }

  function closeMenu() {
    const menu = popover.current;
    if (menu?.open) menu.close();
    else menu?.hidePopover?.();
    trigger.current?.focus();
  }

  function openDialog(nextView: typeof view) {
    closeMenu();
    flushSync(() => setView(nextView));
    dialog.current?.showModal();
  }

  const isHelp = view === 'help';
  const avatarUrl = user.avatarUrl;
  const avatar = avatarUrl && avatarUrl !== failedAvatar ? (
    <Image unoptimized src={avatarUrl} alt="" width={40} height={40} referrerPolicy="no-referrer"
      className="size-full object-cover" onError={() => setFailedAvatar(avatarUrl)} />
  ) : user.fullName.trim().charAt(0) || 'U';
  const avatarClass = 'grid shrink-0 place-items-center overflow-hidden rounded-full bg-primary font-semibold text-primary-foreground';
  const menuItemClass = 'h-10 w-full justify-start gap-3 px-3 font-medium';

  return (
    <>
      <Button ref={trigger} type="button" variant="ghost" popoverTarget={`${id}-menu`}
        onClick={(event) => {
          const menu = popover.current;
          if (!menu || typeof menu.showPopover === 'function') return;
          event.preventDefault();
          positionMenu(menu);
          event.currentTarget.focus();
          menu.showModal();
        }}
        aria-haspopup="dialog" aria-controls={`${id}-menu`}
        aria-label="เมนูบัญชีผู้ใช้" aria-busy={isLoggingOut} disabled={isLoggingOut}
        className={cn('max-w-56 shrink-0 justify-start gap-2.5', compact ? 'size-8 p-0' : 'h-auto px-1.5 py-1.5 sm:px-2')}>
        <span className={cn(avatarClass, compact ? 'size-8' : 'size-9')} aria-hidden="true">{avatar}</span>
        {!compact && (
          <span className="hidden min-w-0 text-left leading-tight sm:grid">
            <span className="truncate font-semibold">{user.fullName}</span>
            <span className="truncate text-xs font-normal text-muted-foreground">{user.email}</span>
          </span>
        )}
      </Button>

      <dialog id={`${id}-menu`} ref={popover} popover="auto" aria-label="เมนูบัญชี"
        onBeforeToggle={(event) => {
          if (event.newState === 'open' && !CSS.supports('position-area: bottom span-left')) {
            positionMenu(event.currentTarget);
          }
        }}
        onClick={(event) => {
          if (!event.currentTarget.open || event.target !== event.currentTarget) return;
          const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
          if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) closeMenu();
        }}
        className="fixed inset-auto m-0 mt-2 w-52 max-w-[calc(100vw-1rem)] justify-self-end rounded-xl border border-border bg-card p-1.5 text-card-foreground shadow-lg backdrop:bg-transparent [position-area:bottom_span-left]">
        {accountTabs.map(({ id: tab, label, icon: Icon }) => (
          <Button key={tab} type="button" variant="ghost" className={menuItemClass} onClick={() => openDialog(tab)}>
            <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
            {label}
          </Button>
        ))}
        <Button type="button" variant="ghost" className={menuItemClass} onClick={() => openDialog('help')}>
          <Headset className="size-4 text-muted-foreground" aria-hidden="true" />
          ช่วยเหลือ
        </Button>
        <hr className="my-1 border-border" />
        <Button type="button" variant="ghost" className={cn(menuItemClass, 'group/logout hover:text-destructive')}
          onClick={() => { closeMenu(); onLogout(); }}>
          <LogOut className="size-4 text-muted-foreground group-hover/logout:text-destructive" aria-hidden="true" />
          ออกจากระบบ
        </Button>
      </dialog>

      <dialog ref={dialog} aria-labelledby={`${id}-title`} onClose={() => trigger.current?.focus()}
        className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-xl border border-border bg-card p-5 text-card-foreground shadow-xl backdrop:bg-foreground/30 sm:p-6">
        <div className="flex items-center justify-between gap-4">
          <h2 id={`${id}-title`} className="text-lg font-semibold">{isHelp ? 'ช่วยเหลือ' : 'บัญชีผู้ใช้'}</h2>
          <Button type="button" variant="ghost" size="icon" aria-label="ปิด" onClick={() => dialog.current?.close()}>
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>

        {isHelp ? (
          <dl className="mt-4 space-y-4 text-sm">
            <div><dt className="font-semibold">บัญชีผู้ใช้</dt><dd className="text-muted-foreground">เปิดเมนูบัญชีแล้วเลือกโปรไฟล์หรือตั้งค่าเพื่อดูข้อมูลบัญชี</dd></div>
            <div><dt className="font-semibold">บันทึกเอกสาร</dt><dd className="text-muted-foreground">กดบันทึกในตัวแก้ไขเอกสารเพื่อเก็บการแก้ไขล่าสุด</dd></div>
            <div><dt className="font-semibold">ส่งออกเอกสาร</dt><dd className="text-muted-foreground">เลือก DOCX หรือ PDF จากปุ่มส่งออกในตัวแก้ไข หรือจากเมนูบนการ์ดเอกสาร</dd></div>
          </dl>
        ) : (
          <>
            <div role="tablist" aria-label="ข้อมูลบัญชี" className="mt-4 flex gap-1 border-b border-border">
              {accountTabs.map(({ id: tab, label }, index) => (
                <Button key={tab} id={`${id}-${tab}`} type="button" variant="ghost" role="tab"
                  aria-selected={view === tab} aria-controls={`${id}-panel-${tab}`} tabIndex={view === tab ? 0 : -1}
                  className="rounded-b-none border-b-2 border-transparent aria-selected:border-primary aria-selected:text-primary"
                  onClick={() => setView(tab)} onKeyDown={(event) => {
                    const tabCount = accountTabs.length;
                    let nextIndex: number;
                    switch (event.key) {
                      case 'Home': nextIndex = 0; break;
                      case 'End': nextIndex = tabCount - 1; break;
                      case 'ArrowLeft': nextIndex = (index + tabCount - 1) % tabCount; break;
                      case 'ArrowRight': nextIndex = (index + 1) % tabCount; break;
                      default: return;
                    }
                    const next = accountTabs[nextIndex].id;
                    event.preventDefault();
                    setView(next);
                    document.getElementById(`${id}-${next}`)?.focus();
                  }}>
                  {label}
                </Button>
              ))}
            </div>
            <div role="tabpanel" id={`${id}-panel-profile`} aria-labelledby={`${id}-profile`}
              hidden={view !== 'profile'} tabIndex={0} className="pt-5">
              <div className="flex items-center gap-3">
                <span className={cn(avatarClass, 'size-12')} aria-hidden="true">{avatar}</span>
                <div className="min-w-0 break-words">
                  <p className="font-semibold">{user.fullName}</p>
                  <p className="text-sm text-muted-foreground">{user.email}</p>
                </div>
              </div>
            </div>
            <div role="tabpanel" id={`${id}-panel-settings`} aria-labelledby={`${id}-settings`}
              hidden={view !== 'settings'} tabIndex={0} className="pt-5 text-sm">
              <dl><dt className="font-semibold">อีเมลที่ใช้เข้าสู่ระบบ</dt><dd className="break-words text-muted-foreground">{user.email}</dd></dl>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
