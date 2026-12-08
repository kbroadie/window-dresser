import '@fontsource-variable/instrument-sans';
import '@fontsource-variable/jost';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ErrorBoundary } from './components/ui';
import { freshenSurfaces } from './io/freshen';
import { startStorage, useStore } from './store';
import './styles.css';

void startStorage();
// What was kept for the free library, which is gone.
if ('caches' in window) for (const c of ['library', 'library-list', 'library-files']) void caches.delete(c);
// Surface pictures that were changed or taken away since they were kept, once the house has opened.
setTimeout(() => void freshenSurfaces().catch(() => {}), 8000);
if (import.meta.env.DEV) Object.assign(window, { store: useStore });

createRoot(document.getElementById('root')!).render(
  <StrictMode><ErrorBoundary><App /></ErrorBoundary></StrictMode>,
);
