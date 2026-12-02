import { useEffect, useMemo, useRef, useState } from 'react';
import { OptionThumb } from '../components/OptionThumb';
import { priceText, sizeText } from '../components/ProductCard';
import { Dialog, download, Field, Icon } from '../components/ui';
import { bookmarkletHref } from '../io/bookmarklet';
import { CSV_TEMPLATE, parseImport, planImport, type ImportKind } from '../io/importer';
import { useMoney, useStore } from '../store';

const KIND: Record<ImportKind, string> = {
  urls: 'a list of links', csv: 'a table', json: 'JSON', capture: 'copied product pages', specs: 'product specifications', backup: 'a full backup', empty: '',
};
const FIELD: Record<string, string> = { sqFtPerUnit: 'coverage', sizeIn: 'size', depthIn: 'depth', imageUrl: 'image', url: 'link', priceAsOf: 'price date' };

/** React refuses javascript: links, which is what a bookmark button has to be. */
function Bookmarklet() {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => { ref.current?.setAttribute('href', bookmarkletHref()); }, []);
  return <a ref={ref} className="btn bookmarklet" draggable onClick={(e) => e.preventDefault()}>Copy to Window Dresser</a>;
}

export function ImportDialog({ onClose }: { onClose: () => void }) {
  const catalog = useStore((s) => s.project.catalog);
  const money = useMoney();
  const { edit, say, replaceAll } = useStore.getState();
  const [text, setText] = useState('');
  const [skip, setSkip] = useState<Set<number>>(new Set());
  const [copied, setCopied] = useState(false);
  const parsed = useMemo(() => parseImport(text), [text]);
  const plan = useMemo(() => planImport(catalog, parsed.drafts), [catalog, parsed]);
  const going = plan.filter((p, i) => !skip.has(i) && (!p.match || p.changed.length > 0));
  const fresh = going.filter((p) => !p.match).length;

  const run = () => {
    if (parsed.backup) {
      replaceAll(parsed.backup.project, parsed.backup.textures);
      say('Backup restored.', true);
    } else {
      edit((p) => {
        for (const item of going) {
          const i = item.match ? p.catalog.findIndex((o) => o.id === item.match!.id) : -1;
          if (i >= 0) p.catalog[i] = { ...item.result, id: item.match!.id };
          else p.catalog.unshift(p.catalog.some((o) => o.id === item.result.id) ? { ...item.result, id: `${item.result.id}-${Math.random().toString(36).slice(2, 6)}` } : item.result);
        }
      });
      say(`Added ${fresh}, updated ${going.length - fresh}.`, true);
    }
    onClose();
  };

  return (
    <Dialog
      title="Import products" size="wide" onClose={onClose}
      footer={
        <><button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={!going.length && !parsed.backup} onClick={run}>
            {parsed.backup ? 'Replace everything with this backup' : going.length ? `Import ${going.length}` : 'Import'}
          </button></>
      }
    >
      <div className="studio">
        <div>
          <Field label="Paste anything here" hint="A list of product links, a CSV table, JSON, pages copied with the bookmark, or a Specifications section." wide>
            <textarea rows={11} value={text} onChange={(e) => { setText(e.target.value); setSkip(new Set()); }} placeholder={'https://www.homedepot.com/p/...\nhttps://www.flooranddecor.com/...'} spellCheck={false} />
          </Field>
          <div className="choice-row">
            <label className="chip"><Icon name="import" size={18} /> Open a file<input type="file" className="sr" accept=".csv,.json,.txt,.tsv" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setText(await f.text()); setSkip(new Set()); } }} /></label>
            <button className="chip" onClick={() => download('window-dresser-template.csv', CSV_TEMPLATE, 'text/csv')}>CSV template</button>
          </div>
          <details open={!text}>
            <summary>Get prices, sizes and photos from a product page</summary>
            <ol className="steps">
              <li>Drag this button to your bookmarks bar, once: <Bookmarklet /></li>
              <li>Open a product page and click the bookmark. It copies the name, price, size and photo link.</li>
              <li>Paste here. You can paste several, one after another.</li>
            </ol>
            <p className="hint">No bookmarks bar? <button className="link" onClick={() => void navigator.clipboard.writeText(bookmarkletHref()).then(() => setCopied(true))}>{copied ? 'Copied' : 'Copy the bookmark address'}</button> and save it as a new bookmark. On a phone, add any bookmark, then edit its address. A link by itself can only give the store, the name and any sizes in the address.</p>
          </details>
        </div>
        <div aria-live="polite">
          {parsed.kind !== 'empty' && <p className="lead">Read as {KIND[parsed.kind]}.</p>}
          {parsed.errors.length > 0 && <ul className="error">{parsed.errors.slice(0, 8).map((e) => <li key={e}>{e}</li>)}{parsed.errors.length > 8 && <li>and {parsed.errors.length - 8} more.</li>}</ul>}
          {parsed.backup && <p className="note">{parsed.backup.project.rooms.length} rooms, {parsed.backup.project.catalog.length} products and {Object.keys(parsed.backup.textures).length} photo textures. This replaces what's here now. You can undo it.</p>}
          <ul className="import-list">
            {plan.map((p, i) => {
              const nothing = !!p.match && !p.changed.length;
              return (
                <li key={i}>
                  <label>
                    <input type="checkbox" disabled={nothing} checked={!nothing && !skip.has(i)} onChange={() => setSkip((s) => { const n = new Set(s); if (!n.delete(i)) n.add(i); return n; })} />
                    <OptionThumb option={p.result} />
                    <span>
                      <span className="pick-name">{p.result.name}</span>
                      <span className="meta">{[p.result.category, money && priceText(p.result), sizeText(p.result)].filter(Boolean).join(' · ')}</span>
                      <span className={`tag${p.match ? '' : ' new'}`}>{nothing ? 'Already up to date' : p.match ? `Updates ${p.changed.map((c) => FIELD[c] ?? c).join(', ')}` : p.result.needsDetails ? 'New, needs details' : 'New'}</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </Dialog>
  );
}
