import { createRoot } from 'react-dom/client';
import { setBaseUrl } from '@workspace/api-client-react';

import App from './App';
import { ErrorBoundary } from '@/features/shared/components/ErrorBoundary';

import '@/features/shared/lib/index.css';
import '@/features/shared/lib/shopora.css';

// Call the API through the Vite dev proxy (relative `/api`) so requests are
// same-origin and work from any client host, not just localhost. Override with
// VITE_API_BASE_URL if serving the frontend from a host without a proxy.
const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? "";
setBaseUrl(apiBaseUrl);

createRoot(document.getElementById('root')!, {
  // Keeps caught errors off reportError(), which would raise the dev overlay.
  onCaughtError: (error, errorInfo) => {
    console.error(error, errorInfo.componentStack);
  },
}).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);