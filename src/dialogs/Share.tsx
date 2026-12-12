import { useMemo, useState } from 'react';
import { Dialog, Icon } from '../components/ui';
import { isFile } from '../io/address';
import { shareUrl } from '../io/share';
import { usedIn } from '../model/apply';
import { useStore } from '../store';

/** A link that holds the house that is showing, to look around and not change. */
export function ShareDialog({ onClose }: { onClose: () => void }) {
  const project = useStore((s) => s.project);
  const [name, setName] = useState('My house');
  const url = useMemo(() => shareUrl(project, name.trim() || 'My house'), [project, name]);
  const [copied, setCopied] = useState('');
  const photos = useMemo(() => { const used = usedIn(project); return project.catalog.some((o) => (o.textureId || isFile(o.look?.model)) && used.has(o.id)); }, [project]);
  return (
    <Dialog title="Share your house" onClose={onClose}>
      <p>Anyone with this link can walk through this house the way it is now. They can't change yours, and later changes don't show in it.</p>
      <p>The layout of the house is in the link, so send it only to people you trust.</p>
      <div className="form share-form">
        <label className="field wide"><span className="field-label">Name</span><input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field wide"><span className="field-label">Link</span><textarea readOnly rows={4} value={url} onFocus={(e) => e.target.select()} /></label>
      </div>
      <div className="choice-row">
        <button className="btn primary" onClick={() => void navigator.clipboard.writeText(url).then(() => setCopied(url))}><Icon name={copied === url ? 'check' : 'copy'} size={18} /> {copied === url ? 'Copied' : 'Copy link'}</button>
        {'share' in navigator && <button className="btn" onClick={() => void navigator.share({ title: `Window Dresser: ${name}`, url }).catch(() => {})}><Icon name="share" size={18} /> Send</button>}
      </div>
      {photos && <p className="note">Your photo textures and the model files you opened stay on this device, so the link shows drawn ones instead.</p>}
    </Dialog>
  );
}
