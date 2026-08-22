import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';

import { AppShell } from '@/app/AppShell';
import { useAppServices } from '@/app/services-context';
import { AppServicesProvider } from '@/app/services';
import { ArenaPage } from '@/features/arena/ArenaPage';

const HistoryPage = lazy(() =>
  import('@/features/history/HistoryPage').then((module) => ({ default: module.HistoryPage })),
);
const HistoryDetailPage = lazy(() =>
  import('@/features/history/HistoryDetailPage').then((module) => ({
    default: module.HistoryDetailPage,
  })),
);
const ModelConfigSheet = lazy(() =>
  import('@/features/model-config/ModelConfigSheet').then((module) => ({
    default: module.ModelConfigSheet,
  })),
);

function RouteFallback() {
  return <main className="mx-auto max-w-5xl px-4 py-8 text-sm text-muted" role="status">正在加载本地页面...</main>;
}

function ConfigSheetSlot() {
  const { configSheetOpen } = useAppServices();
  if (!configSheetOpen) return null;
  return <Suspense fallback={null}><ModelConfigSheet /></Suspense>;
}

export function App() {
  return (
    <BrowserRouter>
      <AppServicesProvider>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<ArenaPage />} />
            <Route path="history" element={<Suspense fallback={<RouteFallback />}><HistoryPage /></Suspense>} />
            <Route path="history/:runId" element={<Suspense fallback={<RouteFallback />}><HistoryDetailPage /></Suspense>} />
          </Route>
        </Routes>
        <ConfigSheetSlot />
      </AppServicesProvider>
    </BrowserRouter>
  );
}
