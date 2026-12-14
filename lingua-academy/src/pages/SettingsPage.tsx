import { useEffect, useRef, useState } from 'react';
import { Download, Upload, Trash2, Volume2 } from 'lucide-react';
import { useStore } from '../lib/store';
import { Page } from '../components/ui';
import { getVoices, hasVoiceFor, onVoices, speak, ttsSupported, voicesFor, recSupported } from '../lib/speech';
import { cn } from '../lib/util';

export default function SettingsPage() {
  const { s, update, reset, importData } = useStore(); const set = s.settings;
  const [, force] = useState(0); const file = useRef<HTMLInputElement>(null); const [msg, setMsg] = useState('');
  useEffect(() => onVoices(() => force((x) => x + 1)), []);
  const deVoices = voicesFor('de-DE'); const enVoices = voicesFor(set.enVariant);
  const exportData = () => { const b = new Blob([JSON.stringify(s)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `lingua-yedek-${new Date().toISOString().slice(0, 10)}.json`; a.click(); };
  const onImport = async (f?: File) => { if (!f) return; try { importData(JSON.parse(await f.text())); setMsg('Yedek yüklendi.'); } catch { setMsg('Dosya okunamadı.'); } };
  const Row = ({ label, children }: { label: string; children: React.ReactNode }) => <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 py-3 last:border-0 dark:border-white/10"><div className="font-semibold">{label}</div><div>{children}</div></div>;
  const seg = (opts: [string, string][], val: string, on: (v: string) => void) => <div className="flex gap-1 rounded-2xl bg-slate-100 p-1 dark:bg-white/10">{opts.map(([v, l]) => <button key={v} onClick={() => on(v)} className={cn('rounded-xl px-3 py-1.5 text-sm font-semibold', val === v ? 'bg-white shadow dark:bg-navy-700' : 'text-slate-500')}>{l}</button>)}</div>;
  return (
    <Page className="max-w-2xl">
      <h1 className="h1">⚙️ Ayarlar</h1>
      <div className="card mt-5">
        <Row label="Adın"><input value={s.name} maxLength={24} onChange={(e) => update((d) => { d.name = e.target.value; })} className="rounded-xl border-2 border-slate-200 bg-transparent px-3 py-1.5 dark:border-white/15" aria-label="Adın" /></Row>
        <Row label="Tema">{seg([['light', 'Açık'], ['dark', 'Koyu'], ['system', 'Sistem']], set.theme, (v) => update((d) => { d.settings.theme = v as 'light'; }))}</Row>
        <Row label="Günlük hedef (dakika)">{seg([['5', '5'], ['10', '10'], ['15', '15'], ['30', '30']], String(set.goalMin), (v) => update((d) => { d.settings.goalMin = +v; }))}</Row>
        <Row label="Tüm dersleri kilitsiz aç"><input type="checkbox" className="h-5 w-5 accent-teal-500" checked={set.unlockAll} onChange={(e) => update((d) => { d.settings.unlockAll = e.target.checked; })} aria-label="Kilitleri aç" /></Row>
      </div>
      <div className="card mt-5"><div className="h2 mb-1">Ses ve telaffuz</div>
        {!ttsSupported() && <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-800">Bu tarayıcı sesli okumayı desteklemiyor. Okunuş yazılarını (Türkçe harflerle) ve IPA’yı kullanabilirsin; Chrome, Edge veya Safari önerilir.</p>}
        <Row label="İngilizce aksan">{seg([['en-GB', 'İngiliz (GB)'], ['en-US', 'Amerikan (US)']], set.enVariant, (v) => update((d) => { d.settings.enVariant = v as 'en-GB'; d.settings.voiceEn = ''; }))}</Row>
        <Row label={`Konuşma hızı (${set.rate.toFixed(1)}×)`}><input type="range" min={0.6} max={1.3} step={0.1} value={set.rate} onChange={(e) => update((d) => { d.settings.rate = +e.target.value; })} aria-label="Konuşma hızı" /></Row>
        <Row label={`Almanca ses (${deVoices.length} bulundu)`}><select className="max-w-[220px] rounded-xl border-2 border-slate-200 bg-transparent px-2 py-1.5 text-sm dark:border-white/15 dark:bg-navy-900" value={set.voiceDe} onChange={(e) => update((d) => { d.settings.voiceDe = e.target.value; })}><option value="">Otomatik (en iyi)</option>{deVoices.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name}</option>)}</select></Row>
        <Row label={`İngilizce ses (${enVoices.length} bulundu)`}><select className="max-w-[220px] rounded-xl border-2 border-slate-200 bg-transparent px-2 py-1.5 text-sm dark:border-white/15 dark:bg-navy-900" value={set.voiceEn} onChange={(e) => update((d) => { d.settings.voiceEn = e.target.value; })}><option value="">Otomatik (en iyi)</option>{enVoices.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name}</option>)}</select></Row>
        <div className="mt-3 flex flex-wrap gap-2"><button className="btn-ghost" onClick={() => speak('Guten Tag! Wie geht es dir?', 'de', set)}><Volume2 size={16} /> Almanca dene</button><button className="btn-ghost" onClick={() => speak('Good morning! How are you today?', 'en', set)}><Volume2 size={16} /> İngilizce dene</button></div>
        <p className="muted mt-3">Ses kalitesi cihazının sesine bağlıdır. {ttsSupported() && getVoices().length > 0 && (!hasVoiceFor('de-DE') || !hasVoiceFor(set.enVariant)) ? 'Bazı diller için cihazında ses yüklü değil; işletim sistemi ayarlarından ek ses paketi indirebilirsin. ' : ''}Mikrofonla telaffuz kontrolü: {recSupported() ? 'bu tarayıcıda destekleniyor ✓' : 'bu tarayıcıda yok (Chrome/Edge önerilir)'}.</p>
      </div>
      <div className="card mt-5"><div className="h2 mb-1">Veri</div><p className="muted">İlerlemen bu cihazın tarayıcısında saklanır. Başka cihaza taşımak için yedek al.</p>
        <div className="mt-3 flex flex-wrap gap-2"><button className="btn-ghost" onClick={exportData}><Download size={16} /> Yedek indir</button><button className="btn-ghost" onClick={() => file.current?.click()}><Upload size={16} /> Yedek yükle</button><input ref={file} type="file" accept="application/json" hidden onChange={(e) => onImport(e.target.files?.[0])} />
          <button className="btn bg-rose-600 text-white hover:bg-rose-700" onClick={() => { if (confirm('Tüm ilerlemen silinecek. Emin misin?')) { reset(); setMsg('Sıfırlandı.'); } }}><Trash2 size={16} /> Her şeyi sıfırla</button></div>
        {msg && <div className="mt-2 text-sm font-semibold text-teal2-600" role="status">{msg}</div>}
      </div>
      <p className="muted mt-5 text-center">Lingua Academy · Bir kelimeyle başla, yeni bir dünyaya açıl.</p>
    </Page>
  );
}
