import { useEffect } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router';
import { AppShell } from './components/AppShell';
import { refreshCatalog } from './lib/catalog';
import { useWishStore } from './lib/store';
import { HistoryPage } from './pages/History';
import { ImportPage } from './pages/Import';
import { NotFoundPage } from './pages/NotFound';
import { OverviewPage } from './pages/Overview';
import { SettingsPage } from './pages/Settings';
import { StatisticsPage } from './pages/Statistics';

export function App() {
  const init = useWishStore((state) => state.init);

  useEffect(() => {
    void init();
    void refreshCatalog();
  }, [init]);

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<OverviewPage />} />
          <Route path="history/:banner?" element={<HistoryPage />} />
          <Route path="statistics" element={<StatisticsPage />} />
          <Route path="import" element={<ImportPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
