import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import AdminApp from './Admin';
import App from './App';
import { probeBackend } from './api';
import { startAccountSync } from './accountSync';
import { isAdminLocation, restoreSpaRedirect } from './adminPath';
import './App.css';
import './chat.css';
import './call.css';
import './admin.css';

restoreSpaRedirect();

void probeBackend().finally(() => {
  if (!isAdminLocation()) startAccountSync();
  createRoot(document.getElementById('root')!).render(
    <StrictMode>{isAdminLocation() ? <AdminApp /> : <App />}</StrictMode>,
  );
});
