import { AudioLines, Box, Image as Img, Shapes, Smile, Type, User } from 'lucide-react';
import { assetUrl } from '@/lib/utils';
import type { Asset } from '@/lib/types';
const ICON: Record<string, any> = { character: User, background: Img, prop: Box, shape: Shapes, icon: Smile, text_preset: Type, audio: AudioLines, font: Type, image: Img, other: Box };
export function AssetThumb({ a, className = 'h-full w-full' }: { a: Asset; className?: string }) {
  const url = assetUrl(a); const Icon = ICON[a.category] || Box;
  return url ? <img src={url} alt={a.name} className={`${className} object-contain`} loading="lazy" /> : <div className={`${className} flex items-center justify-center text-mist-700`}><Icon className="h-7 w-7" /></div>;
}
