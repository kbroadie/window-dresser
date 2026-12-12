import { fullScreen } from './fullscreen';
import { Loading } from './components/Loading';
import { lazy, Suspense, useEffect, useState } from 'react';
import { RoomPanel } from './components/HouseMap';
import { Dialog, IconButton } from './components/ui';
import { OptionsDialog } from './dialogs/Options';
import { PaintMixer } from './dialogs/PaintMixer';
import { MeasuredDialog } from './dialogs/Measured';
import { ProductEditor } from './dialogs/ProductEditor';
import { RoomDialog } from './dialogs/RoomDialog';
import { ShareDialog } from './dialogs/Share';
import { TextureStudio } from './dialogs/TextureStudio';
import { readShareHash } from './io/share';
import { useStore, type DialogState } from './store';

/** The 3D view is most of the app's size, so the drawings open without it. */
const Stage = lazy(() => import('./modes/build/Stage'));
const Docs = lazy(() => import('./modes/docs/Docs'));

function OpenDialog({ d }: { d: DialogState }) {
  const { project, close } = useStore();
  const room = 'roomId' in d ? project.rooms.find((r) => r.id === d.roomId) : undefined;
  const option = 'id' in d && d.id ? project.catalog.find((o) => o.id === d.id) : undefined;
  switch (d.kind) {
    case 'edit': return d.id && !option ? null : <ProductEditor option={option} category={d.category} onClose={close} />;
    case 'texture': return option ? <TextureStudio option={option} onClose={close} /> : null;
    case 'room': return room ? <RoomDialog room={room} onClose={close} /> : null;
    case 'share': return <ShareDialog onClose={close} />;
    case 'options': return <OptionsDialog page={d.page} onClose={close} />;
    case 'mixer': return <PaintMixer onClose={close} />;
    case 'measured': return <MeasuredDialog onClose={close} />;
    case 'rooms': return <Dialog title="Rooms" onClose={close}><RoomPanel /></Dialog>;
  }
}

function Toast() {
  const toast = useStore((s) => s.toast);
  const undo = useStore((s) => s.undo);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => useStore.setState({ toast: null }), 6000);
    return () => clearTimeout(t);
  }, [toast]);
  return <div className="toast-area" role="status">{toast && <div className="toast" key={toast.key}><span>{toast.text}</span>{toast.undo && <button onClick={undo}>Undo</button>}</div>}</div>;
}

export function App() {
  const { ready, mode, dialogs, saveError } = useStore();
  const { setMode, open } = useStore.getState();
  const theme = useStore((s) => s.theme);
  const [badLink, setBadLink] = useState<'old' | 'broken' | null>(null);

  useEffect(() => {
    if (!ready) return;
    const read = () => {
      const s = readShareHash(location.hash);
      if (s === undefined) return;
      if (s && s !== 'old') { useStore.setState({ shared: s, dialogs: [] }); setMode('view'); } else setBadLink(s ?? 'broken');
    };
    read();
    addEventListener('hashchange', read);
    return () => removeEventListener('hashchange', read);
  }, [ready, setMode]);
  useEffect(() => { if (theme) document.documentElement.dataset.theme = theme; else delete document.documentElement.dataset.theme; }, [theme]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const s = useStore.getState(), k = e.key.toLowerCase();
      if (!(e.ctrlKey || e.metaKey) || (k !== 'z' && k !== 'y') || (e.target as HTMLElement).closest?.('input, textarea') || s.dialogs.length || s.shared) return;
      e.preventDefault();
      if (k === 'y' || e.shiftKey) s.redo(); else s.undo();
    };
    // Alt + Enter goes in and out of full screen, anywhere in the app.
    const whole = (e: KeyboardEvent) => { if (e.altKey && e.code === 'Enter' && !e.repeat && document.fullscreenEnabled) { e.preventDefault(); e.stopPropagation(); void fullScreen(!document.fullscreenElement); } };
    addEventListener('keydown', whole, true);
    addEventListener('keydown', key);
    return () => { removeEventListener('keydown', key); removeEventListener('keydown', whole, true); };
  }, []);

  useEffect(() => {
    // On the drawings, Esc still brings up the menu when nothing else is open.
    const key = (e: KeyboardEvent) => {
      const s = useStore.getState();
      if (e.code !== 'Escape' || s.dialogs.length || s.mode !== 'docs' || (e.target as HTMLElement).closest?.('input, textarea')) return;
      e.preventDefault(); s.open({ kind: 'options' });
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  if (!ready) return <Loading title="Opening your project…" steps={[{ text: 'Reading your project from this device', done: false }]} />;

  return (
    <>
      <div className="app">
        {saveError && <p className="save-error" role="alert">{saveError}</p>}
        {mode === 'docs'
          ? <Suspense fallback={<p className="loading">Drawing the sheets…</p>}><Docs /></Suspense>
          : <Suspense fallback={<main className="world"><Loading steps={[{ text: 'Loading the 3D view', done: false }]} /></main>}><Stage /></Suspense>}
        {mode === 'docs' && <IconButton className="hud menu-button" size={22} icon="menu" label="Options (Esc)" onClick={() => open({ kind: 'options' })} />}
      </div>
      <Toast />
      {dialogs.map((d, i) => <OpenDialog key={`${i}-${d.kind}-${'id' in d ? d.id : ''}`} d={d} />)}
      {badLink && <Dialog title="This link didn't work" onClose={() => { setBadLink(null); history.replaceState(null, '', location.pathname + location.search); }}>
        <p>{badLink === 'old' ? 'It was made with an older version of Window Dresser, before the house was in 3D. Ask for a new one.' : "Part of the link is missing, which can happen when it's cut off in a message. Ask for it to be sent again."}</p>
      </Dialog>}
    </>
  );
}
