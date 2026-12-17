import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { Provider as ReduxProvider } from 'react-redux';
import { Toaster } from 'react-hot-toast';
import App from './App.jsx';
import { AuthProvider } from './erp/auth.jsx';
import { createAppStore } from './erp/store';
import { StoreToasts } from './erp/components/ui/StoreToasts';
import { installFormFreeze } from './erp/lib/formFreeze';
import { installEnterSubmit } from './erp/lib/enterSubmit';
import './erp/index.css';
import './erp/dark-theme.css';

installFormFreeze();
installEnterSubmit();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 30 * 60_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const persister = createSyncStoragePersister({
  storage: window.localStorage,
  key: 'gloaro.platform.rq',
});

const store = createAppStore();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ReduxProvider store={store}>
      <PersistQueryClientProvider client={queryClient} persistOptions={{ persister, maxAge: 24 * 60 * 60_000 }}>
        <BrowserRouter>
          <AuthProvider>
            <App />
            <Toaster position="top-right" toastOptions={{ className: 'erp-toast' }} />
            <StoreToasts />
          </AuthProvider>
        </BrowserRouter>
      </PersistQueryClientProvider>
    </ReduxProvider>
  </React.StrictMode>,
);
