'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Modal, Field, Spinner, errMsg } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { toast } from 'sonner';
import { Film, Sliders, Volume2, ArrowRight } from 'lucide-react';
import type { CreativeAsset, Project, Scene } from '@/lib/types';

interface IntegrationModalProps {
  asset: CreativeAsset | null;
  onClose: () => void;
}

// 1. APPLY BACKGROUND TO SCENE MODAL
export function ApplyBackgroundModal({ asset, onClose }: IntegrationModalProps) {
  const router = useRouter();
  const { orgId } = useAuth();
  const [projectId, setProjectId] = useState<string>('');
  const [sceneId, setSceneId] = useState<string>('');
  const [mode, setMode] = useState<'fill' | 'fit' | 'stretch'>('fill');
  const [opacity, setOpacity] = useState<number>(1);
  const [busy, setBusy] = useState(false);

  const { data: projects = [] } = useQuery({
    queryKey: ['projects', 'integration', orgId],
    queryFn: () => api.projects.list({ limit: 50, isArchived: false }),
    enabled: Boolean(asset && orgId),
  });

  useEffect(() => {
    if (projects.length > 0 && !projectId) {
      setProjectId(projects[0].id);
    }
  }, [projects, projectId]);

  const { data: scenes = [] } = useQuery({
    queryKey: ['scenes', 'integration', projectId],
    queryFn: () => api.scenes.list(projectId),
    enabled: Boolean(projectId),
  });

  useEffect(() => {
    if (scenes.length > 0) {
      setSceneId(scenes[0].id);
    } else {
      setSceneId('');
    }
  }, [scenes]);

  if (!asset) return null;

  const handleApply = async () => {
    if (!projectId || !sceneId) {
      toast.error('Please select both a project and target scene.');
      return;
    }
    setBusy(true);
    try {
      await api.assets.applyToScene(asset.id, {
        projectId,
        sceneId,
        mode,
        opacity
      });
      toast.success(`Background "${asset.name}" applied to scene!`);
      onClose();
      router.push('/dashboard?studio=scenes');
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(asset)}
      onClose={onClose}
      title="Apply Background to Animation Scene"
      footer={
        <>
          <button onClick={onClose} className="btn-ghost text-xs">
            Cancel
          </button>
          <button
            onClick={handleApply}
            disabled={busy || !sceneId}
            className="btn-primary text-xs bg-emerald-600 hover:bg-emerald-500"
          >
            {busy && <Spinner />}
            Apply to Scene & Open Studio
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-mist-400">
          Set <strong className="text-mist-200">{asset.name}</strong> as the active background for a scene in your animation project.
        </p>

        <Field label="Target Project">
          <select
            className="field"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                🎬 {p.name}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Target Scene">
          <select
            className="field"
            value={sceneId}
            onChange={(e) => setSceneId(e.target.value)}
            disabled={!scenes.length}
          >
            {scenes.map((s) => (
              <option key={s.id} value={s.id}>
                Scene {s.position + 1}: {s.name}
              </option>
            ))}
          </select>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Sizing Mode">
            <select
              className="field"
              value={mode}
              onChange={(e) => setMode(e.target.value as any)}
            >
              <option value="fill">Fill Canvas (Cover)</option>
              <option value="fit">Fit Within Canvas (Contain)</option>
              <option value="stretch">Stretch to Aspect</option>
            </select>
          </Field>

          <Field label={`Opacity: ${Math.round(opacity * 100)}%`}>
            <input
              type="range"
              min="0.1"
              max="1"
              step="0.05"
              className="w-full mt-2 accent-emerald-500"
              value={opacity}
              onChange={(e) => setOpacity(parseFloat(e.target.value))}
            />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

// 2. INSERT PROP / OBJECT INTO STUDIO CANVAS
export function InsertCanvasObjectModal({ asset, onClose }: IntegrationModalProps) {
  const router = useRouter();
  const { orgId } = useAuth();
  const [projectId, setProjectId] = useState<string>('');
  const [sceneId, setSceneId] = useState<string>('');
  const [posX, setPosX] = useState<number>(200);
  const [posY, setPosY] = useState<number>(200);
  const [scale, setScale] = useState<number>(1);
  const [busy, setBusy] = useState(false);

  const { data: projects = [] } = useQuery({
    queryKey: ['projects', 'integration', orgId],
    queryFn: () => api.projects.list({ limit: 50, isArchived: false }),
    enabled: Boolean(asset && orgId),
  });

  useEffect(() => {
    if (projects.length > 0 && !projectId) {
      setProjectId(projects[0].id);
    }
  }, [projects, projectId]);

  const { data: scenes = [] } = useQuery({
    queryKey: ['scenes', 'integration', projectId],
    queryFn: () => api.scenes.list(projectId),
    enabled: Boolean(projectId),
  });

  useEffect(() => {
    if (scenes.length > 0) {
      setSceneId(scenes[0].id);
    } else {
      setSceneId('');
    }
  }, [scenes]);

  if (!asset) return null;

  const handleInsert = async () => {
    if (!projectId || !sceneId) {
      toast.error('Please select both a project and scene.');
      return;
    }
    setBusy(true);
    try {
      await api.assets.insertToCanvas(asset.id, {
        projectId,
        sceneId,
        positionX: posX,
        positionY: posY,
        scaleX: scale,
        scaleY: scale,
        rotation: 0
      });
      toast.success(`Object "${asset.name}" placed onto Studio Canvas!`);
      onClose();
      router.push('/dashboard?studio=canvas');
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(asset)}
      onClose={onClose}
      title="Insert Object into Studio Canvas"
      footer={
        <>
          <button onClick={onClose} className="btn-ghost text-xs">
            Cancel
          </button>
          <button
            onClick={handleInsert}
            disabled={busy || !sceneId}
            className="btn-primary text-xs bg-amber-600 hover:bg-amber-500"
          >
            {busy && <Spinner />}
            Insert to Canvas & Open Studio
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-mist-400">
          Insert <strong className="text-mist-200">{asset.name}</strong> as an interactive vector object on the active scene stage.
        </p>

        <Field label="Target Project">
          <select
            className="field"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                🎬 {p.name}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Target Scene">
          <select
            className="field"
            value={sceneId}
            onChange={(e) => setSceneId(e.target.value)}
            disabled={!scenes.length}
          >
            {scenes.map((s) => (
              <option key={s.id} value={s.id}>
                Scene {s.position + 1}: {s.name}
              </option>
            ))}
          </select>
        </Field>

        <div className="grid grid-cols-3 gap-3">
          <Field label="Position X">
            <input
              type="number"
              className="field"
              value={posX}
              onChange={(e) => setPosX(parseInt(e.target.value, 10) || 0)}
            />
          </Field>
          <Field label="Position Y">
            <input
              type="number"
              className="field"
              value={posY}
              onChange={(e) => setPosY(parseInt(e.target.value, 10) || 0)}
            />
          </Field>
          <Field label={`Scale: ${scale}x`}>
            <input
              type="number"
              step="0.1"
              min="0.1"
              max="5"
              className="field"
              value={scale}
              onChange={(e) => setScale(parseFloat(e.target.value) || 1)}
            />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

// 3. ADD AUDIO TO TIMELINE MODAL
export function AddAudioTimelineModal({ asset, onClose }: IntegrationModalProps) {
  const router = useRouter();
  const { orgId } = useAuth();
  const [projectId, setProjectId] = useState<string>('');
  const [sceneId, setSceneId] = useState<string>('');
  const [startTimeMs, setStartTimeMs] = useState<number>(0);
  const [volume, setVolume] = useState<number>(1);
  const [busy, setBusy] = useState(false);

  const { data: projects = [] } = useQuery({
    queryKey: ['projects', 'integration', orgId],
    queryFn: () => api.projects.list({ limit: 50, isArchived: false }),
    enabled: Boolean(asset && orgId),
  });

  useEffect(() => {
    if (projects.length > 0 && !projectId) {
      setProjectId(projects[0].id);
    }
  }, [projects, projectId]);

  const { data: scenes = [] } = useQuery({
    queryKey: ['scenes', 'integration', projectId],
    queryFn: () => api.scenes.list(projectId),
    enabled: Boolean(projectId),
  });

  useEffect(() => {
    if (scenes.length > 0) {
      setSceneId(scenes[0].id);
    } else {
      setSceneId('');
    }
  }, [scenes]);

  if (!asset) return null;

  const handleAdd = async () => {
    if (!projectId || !sceneId) {
      toast.error('Please select both a project and scene.');
      return;
    }
    setBusy(true);
    try {
      await api.assets.addToTimeline(asset.id, {
        projectId,
        sceneId,
        startTimeMs,
        durationMs: asset.durationMs || 3000,
        volume
      });
      toast.success(`Audio clip "${asset.name}" added to timeline!`);
      onClose();
      router.push('/dashboard?studio=audio');
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(asset)}
      onClose={onClose}
      title="Add Sound FX / Audio Track to Timeline"
      footer={
        <>
          <button onClick={onClose} className="btn-ghost text-xs">
            Cancel
          </button>
          <button
            onClick={handleAdd}
            disabled={busy || !sceneId}
            className="btn-primary text-xs bg-pink-600 hover:bg-pink-500"
          >
            {busy && <Spinner />}
            Add Track & Open Timeline
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-mist-400">
          Sync <strong className="text-mist-200">{asset.name}</strong> ({asset.durationMs ? `${(asset.durationMs / 1000).toFixed(1)}s` : 'Audio'}) to your project audio timeline.
        </p>

        <Field label="Target Project">
          <select
            className="field"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                🎬 {p.name}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Target Scene">
          <select
            className="field"
            value={sceneId}
            onChange={(e) => setSceneId(e.target.value)}
            disabled={!scenes.length}
          >
            {scenes.map((s) => (
              <option key={s.id} value={s.id}>
                Scene {s.position + 1}: {s.name}
              </option>
            ))}
          </select>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Start Offset (ms)">
            <input
              type="number"
              step="100"
              className="field"
              value={startTimeMs}
              onChange={(e) => setStartTimeMs(parseInt(e.target.value, 10) || 0)}
            />
          </Field>

          <Field label={`Volume: ${Math.round(volume * 100)}%`}>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              className="w-full mt-2 accent-pink-500"
              value={volume}
              onChange={(e) => setVolume(parseFloat(e.target.value))}
            />
          </Field>
        </div>
      </div>
    </Modal>
  );
}
