import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import AdminApp from './Admin';
import App from './App';
import { isAdminLocation, restoreSpaRedirect } from './adminPath';
import './App.css';

restoreSpaRedirect();

createRoot(document.getElementById('root')!).render(
  <StrictMode>{isAdminLocation() ? <AdminApp /> : <App />}</StrictMode>,
);
