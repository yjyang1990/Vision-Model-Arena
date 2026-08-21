import { Aperture, ClockCounterClockwise, Wrench } from '@phosphor-icons/react';
import { NavLink, Outlet } from 'react-router-dom';

import { useAppServices } from '@/app/services-context';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';

export function AppShell() {
  const { configs, openConfigSheet } = useAppServices();
  return (
    <div className="min-h-dvh bg-app text-ink">
      <header className="sticky top-0 z-[var(--layer-header)] h-[68px] border-b border-line bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-full max-w-[1536px] items-center justify-between gap-4 px-4 sm:px-[27px]">
          <NavLink className="flex min-w-0 items-center gap-4" to="/" aria-label="视觉模型竞技场首页">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-white">
              <Aperture aria-hidden="true" size={27} weight="regular" />
            </span>
            <span className="truncate text-xl font-bold tracking-[-0.025em] sm:text-[26px]">
              视觉模型竞技场
            </span>
            <span className="ml-3 hidden rounded-[5px] border border-[#bdd1f6] bg-accent-soft px-3 py-1.5 text-sm font-medium text-accent sm:inline-flex">
              单图对比
            </span>
          </NavLink>
          <nav className="flex items-center gap-1 sm:gap-3" aria-label="主要导航">
            <NavLink
              className={({ isActive }) =>
                cn(
                  'inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] px-3 font-medium hover:bg-accent-soft hover:text-accent',
                  isActive && 'bg-accent-soft text-accent',
                )
              }
              to="/history"
            >
              <ClockCounterClockwise aria-hidden="true" size={21} />
              <span className="hidden sm:inline">历史记录</span>
            </NavLink>
            <Button
              className="px-3"
              icon={<Wrench aria-hidden="true" size={20} />}
              onClick={() => openConfigSheet(configs[0]?.id ?? null)}
            >
              <span className="hidden sm:inline">模型接入</span>
              <span className="sm:hidden">配置</span>
            </Button>
          </nav>
        </div>
      </header>
      <Outlet />
    </div>
  );
}
