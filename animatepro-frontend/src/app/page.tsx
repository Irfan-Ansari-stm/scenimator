import Link from 'next/link';
import { Logo } from '@/components/Logo';

const FEATURES = [
  ['Keyframes you can see', 'Drag diamonds on a timeline, pick an easing curve from a live preview, and scrub the playhead to watch the canvas respond.'],
  ['Describe it, then edit it', 'AI Animate turns a sentence into ordinary keyframes on your object. Nothing is locked: nudge, retime or delete any of them.'],
  ['Characters with real joints', 'Rigged characters move part by part. Swing an arm and the hand follows; walk the body and the whole figure goes with it.'],
  ['Effects that animate too', 'Blur, glow, shadow, colour grades and transitions all use the same keyframe model as position and rotation.'],
  ['Export when it is right', 'Render MP4, WebM, GIF, PNG sequences, SVG or a portable project file at the size your channel needs.'],
  ['Built for teams', 'Workspaces with roles, comments pinned to a moment on the timeline, version snapshots, SSO and API keys.'],
];
export default function Landing() {
  return (
    <main>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5"><Logo /><nav className="flex items-center gap-3 text-sm"><Link href="/pricing" className="text-mist-300 hover:text-white">Pricing</Link><Link href="/login" className="text-mist-300 hover:text-white">Sign in</Link><Link href="/signup" className="btn-primary">Start free</Link></nav></header>
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 pb-20 pt-14 lg:grid-cols-2">
        <div><h1 className="font-display text-5xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">Set two keyframes.<br />We handle the frames between.</h1>
          <p className="mt-6 max-w-lg text-lg text-mist-300">AnimatePro is a 2D animation studio that runs in your browser. Build scenes, rig characters, animate by hand or by prompt, and export video your channel can use.</p>
          <div className="mt-8 flex gap-3"><Link href="/signup" className="btn-primary !px-6 !py-3 text-base">Start animating free</Link><Link href="/login" className="btn-ghost !px-6 !py-3 text-base">Sign in</Link></div></div>
        <div className="panel overflow-hidden p-0" aria-hidden>
          <svg viewBox="0 0 560 360" className="w-full"><rect width="560" height="260" fill="#fff" /><rect y="260" width="560" height="100" fill="#141722" />
            <path d="M60 200 C 160 60, 300 60, 400 190" stroke="#6E56FF" strokeWidth="3" fill="none" strokeDasharray="2 9" strokeLinecap="round" />
            <circle r="26" fill="#6E56FF"><animateMotion dur="3.6s" repeatCount="indefinite" path="M60 200 C 160 60, 300 60, 400 190" /></circle>
            <rect x="480" y="178" width="46" height="46" rx="10" fill="#FFB020"><animateTransform attributeName="transform" type="rotate" from="0 503 201" to="360 503 201" dur="6s" repeatCount="indefinite" /></rect>
            <line x1="40" y1="310" x2="520" y2="310" stroke="#2F3549" strokeWidth="2" />{[60, 230, 400].map((x) => <rect key={x} x={x - 7} y="303" width="14" height="14" rx="2" transform={`rotate(45 ${x} 310)`} fill="#FFB020" />)}
            <rect x="228" y="288" width="4" height="46" fill="#FFB020"><animate attributeName="x" values="58;398;58" dur="3.6s" repeatCount="indefinite" /></rect></svg></div>
      </section>
      <section className="mx-auto max-w-6xl px-6 pb-24"><div className="grid gap-x-12 gap-y-10 md:grid-cols-2 lg:grid-cols-3">{FEATURES.map(([t, d]) => <div key={t}><h2 className="font-display text-xl font-semibold">{t}</h2><p className="mt-2 text-mist-500">{d}</p></div>)}</div></section>
      <footer className="border-t border-ink-700 py-8 text-center text-sm text-mist-700">© {new Date().getFullYear()} AnimatePro</footer>
    </main>
  );
}
