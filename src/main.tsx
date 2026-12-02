import '@fontsource-variable/instrument-sans';
import '@fontsource-variable/jost';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ErrorBoundary } from './components/ui';
import { startStorage, useStore } from './store';
import './styles.css';

void startStorage();
if (import.meta.env.DEV) Object.assign(window, { store: useStore });

createRoot(document.getElementById('root')!).render(
  <StrictMode><ErrorBoundary><App /></ErrorBoundary></StrictMode>,
);
