'use client';
import { create } from 'zustand';
interface UI {
  zoom: 'fit' | number; grid: boolean; snap: boolean; left: boolean; right: boolean; timeline: boolean; preview: boolean; leftTab: string; rightTab: string; tlZoom: number;
  set: (p: Partial<Omit<UI, 'set'>>) => void;
}
export const useUI = create<UI>((set) => ({ zoom: 'fit', grid: false, snap: true, left: true, right: true, timeline: true, preview: false, leftTab: 'assets', rightTab: 'properties', tlZoom: 90, set: (p) => set(p) }));
