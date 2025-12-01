import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { I18nProvider } from './hooks/useI18n';
import { ToastProvider } from './hooks/useToast';
import { IconProvider } from './hooks/useIcons';
import { AuthProvider } from './hooks/useAuth';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <ToastProvider>
      <AuthProvider>
        <I18nProvider>
          <IconProvider>
            <App />
          </IconProvider>
        </I18nProvider>
      </AuthProvider>
    </ToastProvider>
  </React.StrictMode>
);