import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import './styles.css';
import { App } from './App';
import { ToastProvider } from './components/ui';
import { WorkspaceProvider } from './state';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <WorkspaceProvider>
      <ToastProvider>
        <App />
      </ToastProvider>
    </WorkspaceProvider>
  </StrictMode>,
);
