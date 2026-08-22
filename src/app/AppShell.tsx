import { Aperture, ClockCounterClockwise, Wrench } from '@phosphor-icons/react';
import { NavLink, Outlet } from 'react-router-dom';

import { useAppServices } from '@/app/services-context';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';

export function AppShell() {
  const { configs, configSheetOpen, openConfigSheet } = useAppServices();
  return (
    <div
      aria-hidden={configSheetOpen ? 'true' : undefined}
      className="min-h-dvh bg-app text-ink"
      data-application-content
      inert={configSheetOpen}
    >
      <header className="sticky top-0 z-[var(--layer-header)] h-[68px] border-b border-line bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex h-full max-w-[1536px] items-center justify-between gap-4 px-4 sm:px-[27px]">
          <NavLink className="flex min-h-11 min-w-0 items-center gap-3" to="/" aria-label="视觉模型竞技场首页">
            <span className="grid size-10 shrink-0 place-items-center rounded-[14px] bg-accent text-white">
              <Aperture aria-hidden="true" size={26} weight="regular" />
            </span>
            <span aria-hidden="true" className="text-lg font-bold tracking-[-0.035em] sm:hidden">
              模型竞技场
            </span>
            <span className="hidden truncate text-[25px] font-bold tracking-[-0.035em] sm:inline">
              视觉模型竞技场
            </span>
            <span className="ml-2 hidden rounded-full bg-surface-soft px-3 py-1.5 text-sm font-medium text-muted sm:inline-flex">
              单图对比
            </span>
          </NavLink>
          <nav className="flex items-center gap-1 sm:gap-3" aria-label="主要导航">
            <NavLink
              aria-label="历史记录"
              className={({ isActive }) =>
                cn(
                  'inline-flex min-h-11 items-center gap-2 rounded-full px-4 font-medium transition-colors hover:bg-surface-soft hover:text-accent',
                  isActive && 'bg-accent-soft text-accent',
                )
              }
              to="/history"
            >
              <ClockCounterClockwise aria-hidden="true" size={21} />
              <span className="hidden sm:inline">历史记录</span>
            </NavLink>
            <Button
              aria-label="模型接入"
              className="px-3"
              data-config-sheet-fallback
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
