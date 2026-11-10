'use client';
import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Field, Modal, Spinner, errMsg } from './ui';
import { api } from '@/lib/api';
import { fmtBytes } from '@/lib/utils';

export const ASSET_CATS = ['character', 'background', 'prop', 'shape', 'icon', 'text_preset', 'audio', 'font', 'image', 'other'];

export function UploadModal({ open, onClose, defaultCategory = 'image' }: { open: boolean; onClose: () => void; defaultCategory?: string }) {
  const qc = useQueryClient(); const ref = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null); const [name, setName] = useState(''); const [category, setCategory] = useState(defaultCategory); const [tags, setTags] = useState('');
  const m = useMutation({
    mutationFn: () => api.assets.upload(file!, { category, name, tags }),
    onSuccess: () => { toast.success('Uploaded'); qc.invalidateQueries({ queryKey: ['assets'] }); qc.invalidateQueries({ queryKey: ['usage'] }); setFile(null); setName(''); setTags(''); onClose(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Modal open={open} onClose={onClose} title="Upload an asset" footer={<><button className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={!file || !name || m.isPending} onClick={() => m.mutate()}>{m.isPending && <Spinner />}Upload</button></>}>
      <div className="space-y-4">
        <button type="button" onClick={() => ref.current?.click()} className="flex w-full flex-col items-center rounded-xl border border-dashed border-ink-500 px-4 py-8 text-sm text-mist-300 hover:bg-ink-800"><Upload className="mb-2 h-6 w-6" />{file ? `${file.name} (${fmtBytes(file.size)})` : 'Choose a file (SVG, PNG, JPG, audio…)'}</button>
        <input ref={ref} type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setFile(f); if (!name) setName(f.name.replace(/\.[^.]+$/, '')); if (f.type.startsWith('audio')) setCategory('audio'); } }} />
        <Field label="Name"><input className="field" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Category"><select className="field" value={category} onChange={(e) => setCategory(e.target.value)}>{ASSET_CATS.map((c) => <option key={c} value={c}>{c.replace('_', ' ')}</option>)}</select></Field>
        <Field label="Tags" hint="Comma separated"><input className="field" value={tags} onChange={(e) => setTags(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

