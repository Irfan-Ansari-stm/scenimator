'use client';

import { create } from 'zustand';

export interface PanelDimensions {
  leftNavWidth: number;
  assetBrowserWidth: number;
  propertiesPanelWidth: number;
  timelineHeight: number;
}

export const PANEL_DEFAULTS: PanelDimensions = {
  leftNavWidth: 88,
  assetBrowserWidth: 350,
  propertiesPanelWidth: 390,
  timelineHeight: 350,
};

export const PANEL_LIMITS = {
  leftNav: { min: 64, max: 140 },
  assetBrowser: { min: 220, max: 650 },
  propertiesPanel: { min: 260, max: 600 },
  timeline: { min: 200, max: 800 },
} as const;

const STORAGE_KEY = 'animatepro_panel_layout_v1';

function getStoredLayout(): Partial<PanelDimensions> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return {
      leftNavWidth:
        typeof parsed.leftNavWidth === 'number'
          ? Math.max(PANEL_LIMITS.leftNav.min, Math.min(PANEL_LIMITS.leftNav.max, parsed.leftNavWidth))
          : undefined,
      assetBrowserWidth:
        typeof parsed.assetBrowserWidth === 'number'
          ? Math.max(PANEL_LIMITS.assetBrowser.min, Math.min(PANEL_LIMITS.assetBrowser.max, parsed.assetBrowserWidth))
          : undefined,
      propertiesPanelWidth:
        typeof parsed.propertiesPanelWidth === 'number'
          ? Math.max(PANEL_LIMITS.propertiesPanel.min, Math.min(PANEL_LIMITS.propertiesPanel.max, parsed.propertiesPanelWidth))
          : undefined,
      timelineHeight:
        typeof parsed.timelineHeight === 'number'
          ? Math.max(PANEL_LIMITS.timeline.min, Math.min(PANEL_LIMITS.timeline.max, parsed.timelineHeight))
          : undefined,
    };
  } catch {
    return {};
  }
}

function persistLayout(state: {
  leftNavWidth: number;
  assetBrowserWidth: number;
  propertiesPanelWidth: number;
  timelineHeight: number;
}) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        leftNavWidth: state.leftNavWidth,
        assetBrowserWidth: state.assetBrowserWidth,
        propertiesPanelWidth: state.propertiesPanelWidth,
        timelineHeight: state.timelineHeight,
      })
    );
  } catch {
    // ignore quota/security storage errors
  }
}

export type StudioMode = 'canvas' | 'timeline' | 'rigging' | 'scenes' | 'audio';

export interface UI {
  zoom: 'fit' | number;
  grid: boolean;
  snap: boolean;
  left: boolean;
  right: boolean;
  timeline: boolean;
  preview: boolean;
  leftTab: string;
  rightTab: string;
  tlZoom: number;

  // Studio Mode State
  studioMode: StudioMode;
  cameraGuides: boolean;
  rigOverlay: boolean;
  voiceRecorderOpen: boolean;
  activeBoneId: string | null;

  // Resizable Panel Dimensions
  leftNavWidth: number;
  assetBrowserWidth: number;
  propertiesPanelWidth: number;
  timelineHeight: number;

  set: (p: Partial<Omit<UI, 'set' | 'resetLayout' | 'setStudioMode'>>) => void;
  resetLayout: () => void;
  setStudioMode: (mode: StudioMode) => void;
}

export const useUI = create<UI>((set, get) => {
  const initial = getStoredLayout();

  return {
    zoom: 'fit',
    grid: false,
    snap: true,
    left: true,
    right: true,
    timeline: true,
    preview: false,
    leftTab: 'assets',
    rightTab: 'properties',
    tlZoom: 90,

    studioMode: 'canvas',
    cameraGuides: false,
    rigOverlay: false,
    voiceRecorderOpen: false,
    activeBoneId: null,

    leftNavWidth: initial.leftNavWidth ?? PANEL_DEFAULTS.leftNavWidth,
    assetBrowserWidth: initial.assetBrowserWidth ?? PANEL_DEFAULTS.assetBrowserWidth,
    propertiesPanelWidth: initial.propertiesPanelWidth ?? PANEL_DEFAULTS.propertiesPanelWidth,
    timelineHeight: initial.timelineHeight ?? PANEL_DEFAULTS.timelineHeight,

    setStudioMode: (mode: StudioMode) => {
      switch (mode) {
        case 'timeline':
          set({
            studioMode: 'timeline',
            timeline: true,
            timelineHeight: Math.max(get().timelineHeight, 380),
          });
          break;
        case 'rigging':
          set({
            studioMode: 'rigging',
            rigOverlay: true,
            right: true,
            rightTab: 'rigging',
          });
          break;
        case 'scenes':
          set({
            studioMode: 'scenes',
            cameraGuides: true,
            right: true,
            rightTab: 'camera',
          });
          break;
        case 'audio':
          set({
            studioMode: 'audio',
            timeline: true,
            left: true,
            leftTab: 'audio',
            right: true,
            rightTab: 'audio',
          });
          break;
        case 'canvas':
        default:
          set({
            studioMode: 'canvas',
            rigOverlay: false,
            cameraGuides: false,
          });
          break;
      }
    },

    set: (p) => {
      set(p);
      const curr = get();
      if (
        p.leftNavWidth !== undefined ||
        p.assetBrowserWidth !== undefined ||
        p.propertiesPanelWidth !== undefined ||
        p.timelineHeight !== undefined
      ) {
        persistLayout({
          leftNavWidth: curr.leftNavWidth,
          assetBrowserWidth: curr.assetBrowserWidth,
          propertiesPanelWidth: curr.propertiesPanelWidth,
          timelineHeight: curr.timelineHeight,
        });
      }
    },

    resetLayout: () => {
      set({
        leftNavWidth: PANEL_DEFAULTS.leftNavWidth,
        assetBrowserWidth: PANEL_DEFAULTS.assetBrowserWidth,
        propertiesPanelWidth: PANEL_DEFAULTS.propertiesPanelWidth,
        timelineHeight: PANEL_DEFAULTS.timelineHeight,
        left: true,
        right: true,
        timeline: true,
      });
      persistLayout(PANEL_DEFAULTS);
    },
  };
});
