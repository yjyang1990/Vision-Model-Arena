import { BrowserRouter, Route, Routes } from 'react-router-dom';

import { AppShell } from '@/app/AppShell';
import { AppServicesProvider } from '@/app/services';
import { ArenaPage } from '@/features/arena/ArenaPage';
import { HistoryDetailPage } from '@/features/history/HistoryDetailPage';
import { HistoryPage } from '@/features/history/HistoryPage';
import { ModelConfigSheet } from '@/features/model-config/ModelConfigSheet';

export function App() {
  return (
    <BrowserRouter>
      <AppServicesProvider>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<ArenaPage />} />
            <Route path="history" element={<HistoryPage />} />
            <Route path="history/:runId" element={<HistoryDetailPage />} />
          </Route>
        </Routes>
        <ModelConfigSheet />
      </AppServicesProvider>
    </BrowserRouter>
  );
}
