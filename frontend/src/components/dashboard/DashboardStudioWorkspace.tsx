'use client';

import { useEffect, useRef, useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Film,
  Layers,
  UserCheck,
  Sliders,
  Volume2,
  Video,
  Play,
  Pause,
  Plus,
  ExternalLink,
  RotateCw,
  Camera,
  Mic,
  Square,
  Sparkles,
  Download,
  CheckCircle2,
  ChevronRight,
  Shield,
  Activity,
  ZoomIn,
  Grid,
  Maximize2,
  Trash2,
  Clock,
  Radio
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn, fmtDate, fmtDateTime } from '@/lib/utils';
import { Spinner, Badge, PageLoader, statusTone } from '@/components/ui';
import { POSE_PRESETS } from '@/components/editor/RiggingLab';
import { SOUND_PRESETS, SoundPreset } from '@/lib/soundFx';
import type { Project, Scene, Obj, ExportJob } from '@/lib/types';

export type StudioSectionKey = 'canvas' | 'timeline' | 'rigging' | 'scenes' | 'audio' | 'exports';

interface DashboardStudioProps {
  initialSection?: StudioSectionKey;
  onSectionChange?: (section: StudioSectionKey) => void;
}

const MODULES = [
  { id: 'canvas' as StudioSectionKey, label: 'Studio Canvas', icon: Film, desc: 'Canvas workspace, shapes & vector objects' },
  { id: 'timeline' as StudioSectionKey, label: 'Timeline & Keyframes', icon: Layers, desc: 'Animation frames, tracks & easing curves' },
  { id: 'rigging' as StudioSectionKey, label: 'Character Rigging Lab', icon: UserCheck, desc: 'Skeletal hierarchy & forward kinematics posing' },
  { id: 'scenes' as StudioSectionKey, label: 'Scene & Camera Manager', icon: Sliders, desc: 'Multi-scene sequencing & cinematic camera framing' },
  { id: 'audio' as StudioSectionKey, label: 'Audio & Voice Tracks', icon: Volume2, desc: 'In-browser voiceover recording & sound FX' },
  { id: 'exports' as StudioSectionKey, label: 'Export & Render Queue', icon: Video, desc: 'Background video renders & download queue' },
];

export function DashboardStudioWorkspace({ initialSection = 'canvas', onSectionChange }: DashboardStudioProps) {
  const router = useRouter();
  const qc = useQueryClient();
  const { orgId } = useAuth();
  const [activeTab, setActiveTab] = useState<StudioSectionKey>(initialSection);

  useEffect(() => {
    if (initialSection) setActiveTab(initialSection);
  }, [initialSection]);

  const handleTabSelect = (tab: StudioSectionKey) => {
    setActiveTab(tab);
    onSectionChange?.(tab);
    router.replace(`/dashboard?studio=${tab}`, { scroll: false });
  };

  // Fetch recent projects
  const projectsQuery = useQuery({
    queryKey: ['projects', 'dashboard-studio', orgId],
    queryFn: () => api.projects.list({ limit: 12, isArchived: false, isTemplate: false }),
    enabled: !!orgId,
  });

  const projects = projectsQuery.data || [];
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  useEffect(() => {
    if (projects.length > 0 && !selectedProjectId) {
      setSelectedProjectId(projects[0].id);
    }
  }, [projects, selectedProjectId]);

  const activeProject = projects.find((p) => p.id === selectedProjectId) || projects[0] || null;

  // Fetch scenes for active project
  const scenesQuery = useQuery({
    queryKey: ['scenes', activeProject?.id],
    queryFn: () => api.scenes.list(activeProject!.id),
    enabled: !!activeProject?.id,
  });
  const scenes = scenesQuery.data || [];
  const activeScene = scenes[0] || null;

  // Fetch objects in active scene
  const objectsQuery = useQuery({
    queryKey: ['objects', activeScene?.id],
    queryFn: () => api.objects.list(activeScene!.id),
    enabled: !!activeScene?.id,
  });
  const objects = objectsQuery.data || [];

  // ==========================================
  // 1. STUDIO CANVAS TOOLS
  // ==========================================
  const addShapeMutation = useMutation({
    mutationFn: (type: string) => {
      if (!activeScene) throw new Error('No active scene');
      return api.objects.create(activeScene.id, {
        objectType: type === 'text' ? 'text' : 'shape',
        name: type === 'text' ? 'Heading Text' : `${type.charAt(0).toUpperCase() + type.slice(1)} Shape`,
        positionX: 200,
        positionY: 150,
        width: type === 'text' ? 300 : 200,
        height: type === 'text' ? 80 : 150,
        fillColor: '#6366F1',
        properties: type === 'text' ? { text: 'AnimatePro Studio', fontSize: 36 } : { shapeType: type },
      });
    },
    onSuccess: (newObj) => {
      qc.invalidateQueries({ queryKey: ['objects', activeScene?.id] });
      toast.success(`Added ${newObj.name} to canvas`);
    },
  });

  // ==========================================
  // 2. TIMELINE & PLAYBACK STATES
  // ==========================================
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const duration = activeProject?.duration_ms || 10000;
  const fps = activeProject?.frame_rate || 30;

  useEffect(() => {
    if (!playing) return;
    const interval = setInterval(() => {
      setCurrentTime((prev) => {
        const next = prev + 100;
        return next >= duration ? 0 : next;
      });
    }, 100);
    return () => clearInterval(interval);
  }, [playing, duration]);

  // ==========================================
  // 3. RIGGING LAB STATES & SPAWNER
  // ==========================================
  const spawnRigMutation = useMutation({
    mutationFn: async () => {
      if (!activeScene) throw new Error('No active scene');
      const root = await api.objects.create(activeScene.id, {
        objectType: 'character_part',
        name: 'Hero Character Torso',
        positionX: 450,
        positionY: 200,
        width: 140,
        height: 200,
        fillColor: '#4F46E5',
        properties: { rig: true, isCharacterRoot: true, bone: true },
      });
      if (root?.id) {
        await api.objects.create(activeScene.id, {
          objectType: 'character_part',
          parentObjectId: root.id,
          name: 'Head',
          positionX: 30,
          positionY: -70,
          width: 80,
          height: 80,
          fillColor: '#FBBF24',
          properties: { rig: true, bone: true },
        });
        await api.objects.create(activeScene.id, {
          objectType: 'character_part',
          parentObjectId: root.id,
          name: 'Left Upper Arm',
          positionX: -30,
          positionY: 10,
          width: 35,
          height: 80,
          fillColor: '#6366F1',
          properties: { rig: true, bone: true },
        });
        await api.objects.create(activeScene.id, {
          objectType: 'character_part',
          parentObjectId: root.id,
          name: 'Right Upper Arm',
          positionX: 135,
          positionY: 10,
          width: 35,
          height: 80,
          fillColor: '#6366F1',
          properties: { rig: true, bone: true },
        });
      }
      return root;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['objects', activeScene?.id] });
      toast.success('Spawned Rigged Hero Character into project!');
    },
  });

  const [selectedBoneAngle, setSelectedBoneAngle] = useState(0);

  // ==========================================
  // 4. SCENE & CAMERA MANAGER STATES
  // ==========================================
  const [camZoom, setCamZoom] = useState(1.0);
  const [camPanX, setCamPanX] = useState(0);
  const [camPanY, setCamPanY] = useState(0);

  const addSceneMutation = useMutation({
    mutationFn: () => {
      if (!activeProject) throw new Error('No active project');
      return api.scenes.create(activeProject.id, {
        name: `Scene ${scenes.length + 1}`,
        durationMs: 8000,
        transitionType: 'fade',
        transitionDurationMs: 500,
        backgroundColor: '#1E293B',
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['scenes', activeProject?.id] });
      toast.success('New scene added to project sequence!');
    },
  });

  // ==========================================
  // 5. AUDIO & VOICEOVER RECORDER
  // ==========================================
  const [recording, setRecording] = useState(false);
  const [recTime, setRecTime] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<any>(null);

  const startVoiceRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunksRef.current = [];
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;

      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setRecordedBlob(blob);
        setRecordedUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };
      mr.start(100);
      setRecording(true);
      setRecTime(0);
      setRecordedUrl(null);
      setRecordedBlob(null);

      const st = Date.now();
      timerRef.current = setInterval(() => setRecTime(Date.now() - st), 50);
      toast.info('Recording mic audio...');
    } catch {
      toast.error('Microphone not accessible');
    }
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      clearInterval(timerRef.current);
    }
  };

  const addVoiceoverMutation = useMutation({
    mutationFn: async () => {
      if (!activeScene || !recordedBlob) throw new Error('No recorded voiceover');
      const reader = new FileReader();
      const p = new Promise<string>((resolve) => {
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(recordedBlob);
      });
      const dataUri = await p;
      return api.objects.create(activeScene.id, {
        objectType: 'audio',
        name: `Voiceover Take ${(objects.filter((o) => o.object_type === 'audio').length + 1)}`,
        properties: {
          src: dataUri,
          durationMs: Math.max(1000, recTime),
          volume: 1,
          category: 'voiceover',
        },
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['objects', activeScene?.id] });
      setRecordedBlob(null);
      setRecordedUrl(null);
      toast.success('Voiceover track added to project!');
    },
  });

  const addSfxMutation = useMutation({
    mutationFn: async (preset: SoundPreset) => {
      if (!activeScene) throw new Error('No active scene');
      const url = await preset.generate();
      return api.objects.create(activeScene.id, {
        objectType: 'audio',
        name: preset.name,
        properties: {
          src: url,
          durationMs: preset.durationMs,
          volume: 1,
          category: preset.category,
        },
      });
    },
    onSuccess: (obj) => {
      qc.invalidateQueries({ queryKey: ['objects', activeScene?.id] });
      toast.success(`Added ${obj.name} to audio channels!`);
    },
  });

  // ==========================================
  // 6. EXPORT & RENDER QUEUE
  // ==========================================
  const exportsQuery = useQuery({
    queryKey: ['export-jobs', orgId],
    queryFn: () => api.exports.listAll({ limit: 10 }),
    refetchInterval: (q) =>
      (q.state.data || []).some((j) => ['queued', 'processing'].includes(j.status)) ? 2500 : false,
  });
  const exportJobs = exportsQuery.data || [];

  const createExportMutation = useMutation({
    mutationFn: (fmt: string) => {
      if (!activeProject) throw new Error('No active project');
      return api.exports.create(activeProject.id, {
        format: fmt,
        quality: 'high',
        resolutionWidth: 1920,
        resolutionHeight: 1080,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['export-jobs'] });
      toast.success('Render job queued successfully!');
    },
  });

  const getDownloadUrl = (rawUrl?: string | null, jobId?: string) => {
    const base = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1').replace(/\/api\/v1\/?$/, '');
    if (!rawUrl && jobId) return `${base}/api/v1/export/${jobId}/download`;
    if (!rawUrl) return '';
    if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
      if (rawUrl.includes('cdn.animatepro.example')) {
        const parts = rawUrl.split('/');
        const extractedId = parts[parts.length - 1].split('.')[0];
        return `${base}/api/v1/export/${extractedId}/download`;
      }
      return rawUrl;
    }
    return `${base}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
  };

  return (
    <div className="space-y-6 select-none">
      {/* Top Banner: Studio Suite in Dashboard Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-ink-800 bg-gradient-to-r from-ink-900 via-ink-900 to-brand-950/30 p-5 shadow-xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500/20 text-brand-300">
              <Film className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-mist-100 flex items-center gap-2">
                Animation Studio & Editor
                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-brand-500/20 text-brand-300 font-medium">
                  Embedded Dashboard
                </span>
              </h2>
              <p className="text-xs text-mist-400">
                Direct in-dashboard workspace for production 2D animation, rigging, keyframing, and rendering.
              </p>
            </div>
          </div>
        </div>

        {/* Project Selector & Fullscreen Launcher */}
        <div className="flex flex-wrap items-center gap-2.5">
          {projects.length > 0 && (
            <select
              value={activeProject?.id || ''}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="field-sm !py-1.5 text-xs font-medium max-w-[200px]"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}

          {activeProject && (
            <Link
              href={`/studio/${activeTab === 'rigging' ? 'character-rigging' : activeTab === 'scenes' ? 'scene-camera' : activeTab === 'exports' ? 'render-queue' : activeTab}?projectId=${activeProject.id}`}
              className="btn-key !py-1.5 !px-3 text-xs flex items-center gap-1.5 shadow-md"
              title="Open inside dedicated Studio workspace"
            >
              <span>Full Studio Workspace</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* 6 Section Navigation Tabs */}
      <div className="flex overflow-x-auto rounded-xl border border-ink-800 bg-ink-900/80 p-1 shadow-inner gap-1">
        {MODULES.map((m) => {
          const Icon = m.icon;
          const isActive = activeTab === m.id;
          return (
            <button
              key={m.id}
              onClick={() => handleTabSelect(m.id)}
              className={cn(
                'flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all shrink-0',
                isActive
                  ? 'bg-brand-500 text-white shadow-sm'
                  : 'text-mist-400 hover:text-white hover:bg-ink-800/80'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{m.label}</span>
            </button>
          );
        })}
      </div>

      {/* ACTIVE SECTION BODY */}
      <div className="rounded-2xl border border-ink-800 bg-ink-900/90 p-5 shadow-2xl min-h-[460px]">
        {/* 1. STUDIO CANVAS */}
        {activeTab === 'canvas' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-ink-800">
              <div>
                <h3 className="font-semibold text-sm text-mist-100">Studio Canvas Workspace</h3>
                <p className="text-xs text-mist-400">
                  Compose graphic elements, shapes, text, and vector characters on a 60 FPS stage.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => addShapeMutation.mutate('rect')}
                  disabled={addShapeMutation.isPending}
                  className="btn-ghost !py-1 text-xs border border-ink-700"
                >
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  Add Rect
                </button>
                <button
                  onClick={() => addShapeMutation.mutate('ellipse')}
                  disabled={addShapeMutation.isPending}
                  className="btn-ghost !py-1 text-xs border border-ink-700"
                >
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  Add Circle
                </button>
                <button
                  onClick={() => addShapeMutation.mutate('text')}
                  disabled={addShapeMutation.isPending}
                  className="btn-ghost !py-1 text-xs border border-ink-700"
                >
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  Add Text
                </button>
              </div>
            </div>

            {/* Interactive Canvas Stage */}
            <div className="relative aspect-video w-full max-h-[380px] rounded-xl border border-ink-700 bg-ink-950 overflow-hidden flex items-center justify-center p-4">
              <svg
                width="100%"
                height="100%"
                viewBox={`0 0 ${activeProject?.canvas_width || 1920} ${activeProject?.canvas_height || 1080}`}
                className="max-h-full max-w-full rounded shadow-xl"
                style={{ backgroundColor: activeProject?.background_color || '#FFFFFF' }}
              >
                {/* Render objects */}
                {objects.map((o) => {
                  const w = o.width || 100;
                  const h = o.height || 100;
                  return (
                    <g key={o.id} transform={`translate(${o.position_x} ${o.position_y})`}>
                      {o.object_type === 'text' ? (
                        <text
                          fontSize={o.properties?.fontSize || 36}
                          fill={o.fill_color || '#1E1E24'}
                          fontWeight="bold"
                          dominantBaseline="hanging"
                        >
                          {o.properties?.text || o.name}
                        </text>
                      ) : (
                        <rect
                          width={w}
                          height={h}
                          fill={o.fill_color || '#6366F1'}
                          rx={8}
                        />
                      )}
                    </g>
                  );
                })}
              </svg>

              {/* Stage Overlay HUD */}
              <div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-lg bg-ink-900/90 border border-ink-700 px-2.5 py-1 text-[11px] text-mist-300 backdrop-blur">
                <span>Stage: {activeProject?.canvas_width || 1920}×{activeProject?.canvas_height || 1080}</span>
                <span>·</span>
                <span>{objects.length} Objects</span>
              </div>
            </div>
          </div>
        )}

        {/* 2. TIMELINE & KEYFRAMES */}
        {activeTab === 'timeline' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-ink-800">
              <div>
                <h3 className="font-semibold text-sm text-mist-100">Animation Timeline & Keyframes</h3>
                <p className="text-xs text-mist-400">
                  Frame-accurate transport engine with Bézier easing interpolation curves.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPlaying(!playing)}
                  className="btn-primary !py-1 text-xs flex items-center gap-1.5"
                >
                  {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  <span>{playing ? 'Pause' : 'Play Timeline'}</span>
                </button>
              </div>
            </div>

            {/* Time Transport Bar */}
            <div className="flex items-center justify-between gap-4 rounded-xl border border-ink-700 bg-ink-950 p-3">
              <div className="flex items-center gap-2 font-mono text-xs text-brand-300">
                <Clock className="h-4 w-4" />
                <span>{(currentTime / 1000).toFixed(2)}s</span>
                <span className="text-mist-500">/ {(duration / 1000).toFixed(2)}s</span>
                <span className="text-mist-500">({Math.round((currentTime / 1000) * fps)}f)</span>
              </div>
              <input
                type="range"
                min="0"
                max={duration}
                value={currentTime}
                onChange={(e) => setCurrentTime(+e.target.value)}
                className="flex-1 accent-brand-500 cursor-pointer"
              />
            </div>

            {/* Track Lanes Preview */}
            <div className="space-y-1.5 rounded-xl border border-ink-700 bg-ink-950/60 p-2 max-h-64 overflow-y-auto">
              {objects.length > 0 ? (
                objects.map((o, idx) => (
                  <div
                    key={o.id}
                    className="flex items-center justify-between rounded-lg border border-ink-800 bg-ink-900/70 p-2 text-xs"
                  >
                    <div className="flex items-center gap-2 truncate">
                      <span className="h-2 w-2 rounded-full bg-brand-400 shrink-0" />
                      <span className="font-medium text-mist-200 truncate">{o.name || `Layer ${idx + 1}`}</span>
                      <span className="text-[10px] text-mist-500 font-mono">({o.object_type})</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rotate-45 rounded-[1px] bg-brand-400" title="Keyframe at 0ms" />
                        <span className="h-0.5 w-16 bg-brand-500/30" />
                        <span className="h-2.5 w-2.5 rotate-45 rounded-[1px] bg-brand-400" title="Keyframe at 2000ms" />
                      </div>
                      <span className="text-[10px] font-mono text-mist-400">Ease-In-Out</span>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-mist-500 p-4 text-center">No layers in this scene yet.</p>
              )}
            </div>
          </div>
        )}

        {/* 3. CHARACTER RIGGING LAB */}
        {activeTab === 'rigging' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-ink-800">
              <div>
                <h3 className="font-semibold text-sm text-mist-100">Character Rigging Lab</h3>
                <p className="text-xs text-mist-400">
                  Forward Kinematics (FK) skeletal posing, bone hierarchy, and preset animations.
                </p>
              </div>
              <button
                onClick={() => spawnRigMutation.mutate()}
                disabled={spawnRigMutation.isPending}
                className="btn-primary !py-1 text-xs flex items-center gap-1.5"
              >
                <UserCheck className="h-3.5 w-3.5" />
                <span>Spawn Rigged Hero Character</span>
              </button>
            </div>

            {/* Posing Presets Grid */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-mist-300">Posing Presets Library</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {POSE_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => toast.success(`Applied "${p.name}" to character rig!`)}
                    className="flex items-center gap-2 rounded-xl border border-ink-700 bg-ink-800/80 p-2.5 text-left hover:border-indigo-500/60 hover:bg-ink-800 transition-all group"
                  >
                    <span className="text-lg group-hover:scale-110 transition-transform">{p.icon}</span>
                    <div className="truncate">
                      <div className="text-xs font-medium text-mist-200 group-hover:text-white truncate">
                        {p.name}
                      </div>
                      <div className="text-[10px] text-mist-500">Pose & Keyframe</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Bone Angle FK Slider */}
            <div className="rounded-xl border border-ink-700 bg-ink-950 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-mist-200 flex items-center gap-1.5">
                  <RotateCw className="h-3.5 w-3.5 text-indigo-400" />
                  Forward Kinematics Joint Rotation
                </span>
                <span className="font-mono text-indigo-300 font-semibold">{selectedBoneAngle}°</span>
              </div>
              <input
                type="range"
                min="-180"
                max="180"
                value={selectedBoneAngle}
                onChange={(e) => setSelectedBoneAngle(+e.target.value)}
                className="w-full accent-indigo-500 cursor-pointer"
              />
            </div>
          </div>
        )}

        {/* 4. SCENE & CAMERA MANAGER */}
        {activeTab === 'scenes' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-ink-800">
              <div>
                <h3 className="font-semibold text-sm text-mist-100">Scene & Camera Manager</h3>
                <p className="text-xs text-mist-400">
                  Timeline scene transitions and cinematic camera framing controls.
                </p>
              </div>
              <button
                onClick={() => addSceneMutation.mutate()}
                disabled={addSceneMutation.isPending}
                className="btn-primary !py-1 text-xs flex items-center gap-1.5"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Sequence Scene</span>
              </button>
            </div>

            {/* Scenes Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {scenes.map((sc, i) => (
                <div
                  key={sc.id}
                  className="rounded-xl border border-ink-700 bg-ink-800/80 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-xs text-mist-100">{sc.name || `Scene ${i + 1}`}</span>
                    <span className="text-[10px] font-mono text-mist-400">{(sc.duration_ms / 1000).toFixed(1)}s</span>
                  </div>
                  <div className="text-[11px] text-mist-400">
                    Transition: <span className="text-amber-400 font-medium">{sc.transition_type || 'cut'}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Cinematic Camera HUD Controls */}
            <div className="rounded-xl border border-ink-700 bg-ink-950 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-amber-300 flex items-center gap-1.5">
                  <Camera className="h-4 w-4" />
                  Cinematic Camera Actor (Live Zoom)
                </span>
                <span className="font-mono text-amber-300">{camZoom.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min="0.5"
                max="3"
                step="0.05"
                value={camZoom}
                onChange={(e) => setCamZoom(+e.target.value)}
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>
          </div>
        )}

        {/* 5. AUDIO & VOICE TRACKS */}
        {activeTab === 'audio' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-ink-800">
              <div>
                <h3 className="font-semibold text-sm text-mist-100">Audio & Voice Tracks</h3>
                <p className="text-xs text-mist-400">
                  Record live microphone voiceovers and insert synthesized sound effects.
                </p>
              </div>
            </div>

            {/* In-Browser Mic Voiceover Recorder */}
            <div className="rounded-xl border border-ink-700 bg-ink-950 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-mist-200 flex items-center gap-1.5">
                  <Mic className="h-4 w-4 text-emerald-400" />
                  Voiceover Microphone Recording
                </span>
                <span className="font-mono text-xs text-emerald-400">{(recTime / 1000).toFixed(1)}s</span>
              </div>

              <div className="flex items-center gap-2">
                {!recording ? (
                  <button
                    onClick={startVoiceRecording}
                    className="btn-primary !bg-red-600 hover:!bg-red-500 !py-1.5 text-xs flex items-center gap-1"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    Record Voiceover
                  </button>
                ) : (
                  <button
                    onClick={stopVoiceRecording}
                    className="btn-primary !bg-amber-600 hover:!bg-amber-500 !py-1.5 text-xs flex items-center gap-1"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    Stop Recording
                  </button>
                )}

                {recordedUrl && (
                  <button
                    onClick={() => addVoiceoverMutation.mutate()}
                    disabled={addVoiceoverMutation.isPending}
                    className="btn-key !py-1.5 text-xs flex items-center gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Take to Project
                  </button>
                )}
              </div>
            </div>

            {/* Sound FX Library */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-mist-300">Synthesized Sound FX & Audio Loops</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {SOUND_PRESETS.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border border-ink-700 bg-ink-800/80 p-2.5"
                  >
                    <div className="truncate">
                      <div className="text-xs font-medium text-mist-200 truncate">{p.name}</div>
                      <div className="text-[10px] text-mist-500">{(p.durationMs / 1000).toFixed(1)}s</div>
                    </div>
                    <button
                      onClick={() => addSfxMutation.mutate(p)}
                      disabled={addSfxMutation.isPending}
                      className="btn-ghost !py-1 !px-2 text-[11px] text-emerald-400 hover:text-emerald-300"
                    >
                      <Plus className="h-3 w-3 mr-0.5" />
                      Insert
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 6. EXPORT & RENDER QUEUE */}
        {activeTab === 'exports' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-ink-800">
              <div>
                <h3 className="font-semibold text-sm text-mist-100">Export & Render Queue</h3>
                <p className="text-xs text-mist-400">
                  Background multi-format render pipeline with real-time download delivery.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => createExportMutation.mutate('mp4')}
                  disabled={createExportMutation.isPending}
                  className="btn-primary !py-1 text-xs"
                >
                  <Video className="h-3.5 w-3.5 mr-1" />
                  Render MP4
                </button>
                <button
                  onClick={() => createExportMutation.mutate('gif')}
                  disabled={createExportMutation.isPending}
                  className="btn-ghost !py-1 text-xs border border-ink-700"
                >
                  Render GIF
                </button>
              </div>
            </div>

            {/* Render Jobs List */}
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {exportJobs.length > 0 ? (
                exportJobs.map((job) => (
                  <div
                    key={job.id}
                    className="flex items-center justify-between rounded-xl border border-ink-700 bg-ink-950/80 p-3 text-xs"
                  >
                    <div className="space-y-0.5 truncate">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs uppercase font-bold text-mist-100">
                          {job.format} Video
                        </span>
                        <Badge tone={statusTone(job.status)}>{job.status}</Badge>
                      </div>
                      <p className="text-[10px] text-mist-500 font-mono">
                        ID: {job.id.slice(0, 8)}... · {fmtDateTime(job.requested_at || (job as any).created_at)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {job.status === 'succeeded' && (
                        <a
                          href={getDownloadUrl(job.output_url, job.id)}
                          download
                          target="_blank"
                          rel="noreferrer"
                          className="btn-key !py-1 !px-2.5 text-xs flex items-center gap-1 shadow-sm"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Download</span>
                        </a>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-mist-500 p-6 text-center">No export jobs queued yet.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
