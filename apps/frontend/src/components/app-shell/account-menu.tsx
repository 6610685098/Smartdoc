'use client';

import { Fragment, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import Image from 'next/image';
import { CircleQuestionMark, LockKeyhole, LogOut, Settings, UserRound, X } from 'lucide-react';
import type { AuthUser } from '@smartdoc/types';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const accountTabs = [
  { id: 'profile', label: 'โปรไฟล์', menuLabel: 'โปรไฟล์', icon: UserRound },
  { id: 'security', label: 'ความปลอดภัย', menuLabel: null, icon: LockKeyhole },
  { id: 'settings', label: 'ขั้นสูง', menuLabel: 'ตั้งค่า', icon: Settings },
  { id: 'help', label: 'ช่วยเหลือ', menuLabel: 'ช่วยเหลือ', icon: CircleQuestionMark },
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
  const [view, setView] = useState<AccountTab>('profile');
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

  function openDialog(nextView: AccountTab) {
    closeMenu();
    flushSync(() => setView(nextView));
    dialog.current?.showModal();
  }

  const activeLabel = accountTabs.find(({ id }) => id === view)?.label;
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
        {accountTabs.map(({ id: tab, menuLabel, icon: Icon }) => menuLabel && (
          <Button key={tab} type="button" variant="ghost" className={menuItemClass} onClick={() => openDialog(tab)}>
            <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
            {menuLabel}
          </Button>
        ))}
        <hr className="my-1 border-border" />
        <Button type="button" variant="ghost" className={cn(menuItemClass, 'group/logout hover:text-destructive')}
          onClick={() => { closeMenu(); onLogout(); }}>
          <LogOut className="size-4 text-muted-foreground group-hover/logout:text-destructive" aria-hidden="true" />
          ออกจากระบบ
        </Button>
      </dialog>

      <dialog ref={dialog} aria-labelledby={`${id}-${view === 'help' ? 'panel-title' : 'title'}`} onClose={() => trigger.current?.focus()}
        className="fixed inset-0 m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-3xl overflow-y-auto rounded-2xl border border-neutral-200 bg-[#f7f7f7] p-1 text-neutral-900 shadow-xl backdrop:bg-neutral-900/30">
        <div className="grid min-h-[min(29rem,calc(100dvh-2.25rem))] grid-cols-[7rem_minmax(0,1fr)] min-[480px]:grid-cols-[10rem_minmax(0,1fr)] sm:grid-cols-[13rem_minmax(0,1fr)]">
          <div className="flex flex-col px-2 pb-2 pt-3 sm:px-4 sm:pb-4 sm:pt-5">
            <h2 id={`${id}-title`} className="px-1 text-sm font-semibold sm:px-2 sm:text-base">ตั้งค่า</h2>
            <div role="tablist" aria-label="ข้อมูลบัญชี" aria-orientation="vertical" className="mt-3 flex flex-1 flex-col gap-1">
              <div aria-hidden="true" className="px-1 pt-2 text-xs font-medium text-neutral-500 sm:px-2">บัญชีผู้ใช้</div>
              {accountTabs.map(({ id: tab, label, icon: Icon }, index) => (
                <Fragment key={tab}>
                  {tab === 'settings' && (
                    <div aria-hidden="true" className="mt-2 border-t border-dashed border-neutral-300 px-1 pt-2 text-xs font-medium text-neutral-500 sm:px-2">
                      ทั่วไป
                    </div>
                  )}
                  <Button id={`${id}-${tab}`} type="button" variant="ghost" role="tab"
                    aria-selected={view === tab} aria-controls={`${id}-panel-${tab}`} tabIndex={view === tab ? 0 : -1}
                    className={cn('h-9 justify-start gap-1.5 whitespace-normal border-l-2 border-transparent px-1.5 text-left text-xs font-medium hover:bg-neutral-200/70 hover:text-neutral-900 aria-selected:border-primary aria-selected:bg-neutral-200/70 sm:gap-2 sm:px-2.5 sm:text-sm',
                      tab === 'help' && 'mt-auto')}
                    onClick={() => setView(tab)} onKeyDown={(event) => {
                      const tabCount = accountTabs.length;
                      let nextIndex: number;
                      switch (event.key) {
                        case 'Home': nextIndex = 0; break;
                        case 'End': nextIndex = tabCount - 1; break;
                        case 'ArrowUp': nextIndex = (index + tabCount - 1) % tabCount; break;
                        case 'ArrowDown': nextIndex = (index + 1) % tabCount; break;
                        default: return;
                      }
                      const next = accountTabs[nextIndex].id;
                      event.preventDefault();
                      setView(next);
                      document.getElementById(`${id}-${next}`)?.focus();
                    }}>
                    <Icon className="size-4 shrink-0 text-neutral-600" aria-hidden="true" />
                    {label}
                  </Button>
                </Fragment>
              ))}
            </div>
          </div>

          <div className="flex min-w-0 flex-col rounded-xl border border-neutral-200 bg-white px-3 py-3 sm:px-6 sm:py-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h3 id={`${id}-panel-title`} className="text-lg font-semibold">{activeLabel}</h3>
              <Button type="button" variant="ghost" size="icon" aria-label="ปิด" className="shrink-0 text-neutral-500"
                onClick={() => dialog.current?.close()}>
                <X className="size-4" aria-hidden="true" />
              </Button>
            </div>
            <div role="tabpanel" id={`${id}-panel-profile`} aria-labelledby={`${id}-profile`} hidden={view !== 'profile'} tabIndex={0}>
              <dl className="space-y-3 text-sm">
                <div>
                  <dt className="mb-2 font-medium">รูปโปรไฟล์</dt>
                  <dd><span className={cn(avatarClass, 'size-14 rounded-xl')} aria-hidden="true">{avatar}</span></dd>
                </div>
                <div className="border-t border-dashed border-neutral-300 pt-3">
                  <dt className="font-medium">ชื่อ</dt>
                  <dd className="mt-1 wrap-anywhere rounded-lg border border-neutral-200 px-2.5 py-2">{user.fullName}</dd>
                </div>
                <div>
                  <dt className="font-medium">อีเมล</dt>
                  <dd className="mt-1 wrap-anywhere rounded-lg border border-neutral-200 px-2.5 py-2">{user.email}</dd>
                </div>
              </dl>
            </div>
            <div role="tabpanel" id={`${id}-panel-security`} aria-labelledby={`${id}-security`} hidden={view !== 'security'} tabIndex={0}>
              <p className="text-sm text-neutral-600">การตั้งค่าความปลอดภัยจะเปิดให้ใช้งานภายหลัง</p>
            </div>
            <div role="tabpanel" id={`${id}-panel-settings`} aria-labelledby={`${id}-settings`} hidden={view !== 'settings'} />
            <div role="tabpanel" id={`${id}-panel-help`} aria-labelledby={`${id}-help`} hidden={view !== 'help'} tabIndex={0}>
              <dl className="space-y-4 text-sm">
                <div><dt className="font-semibold">ข้อมูลบัญชี</dt><dd className="text-neutral-600">เลือกโปรไฟล์เพื่อดูข้อมูลบัญชี</dd></div>
                <div><dt className="font-semibold">บันทึกเอกสาร</dt><dd className="text-neutral-600">กดบันทึกในตัวแก้ไขเอกสารเพื่อเก็บการแก้ไขล่าสุด</dd></div>
                <div><dt className="font-semibold">ส่งออกเอกสาร</dt><dd className="text-neutral-600">เลือก DOCX หรือ PDF จากปุ่มส่งออกในตัวแก้ไข หรือจากเมนูบนการ์ดเอกสาร</dd></div>
              </dl>
            </div>
          </div>
        </div>
      </dialog>
    </>
  );
}
