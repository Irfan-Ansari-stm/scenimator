import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  metadataBase: new URL('http://localhost:3000'),
  title: {
    default: 'AnimatePro — Professional 2D Animation Studio in Your Browser',
    template: '%s · AnimatePro',
  },
  description:
    'AnimatePro is a modern browser-based 2D motion design studio with visual keyframing, rigged characters, timeline effects, and high-quality video exports in MP4, WebM, and GIF.',
  keywords: [
    '2D Animation',
    'Motion Design',
    'Keyframe Animation',
    'Browser Animation Studio',
    'Character Rigging',
    'SVG Animation',
    'Video Export',
  ],
  authors: [{ name: 'AnimatePro Team' }],
  openGraph: {
    title: 'AnimatePro — Professional 2D Animation Studio in Your Browser',
    description:
      'Build scenes, rig character hierarchies, sculpt easing curves, and export video directly from your browser.',
    siteName: 'AnimatePro',
    type: 'website',
    locale: 'en_US',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'AnimatePro — Professional 2D Animation Studio',
    description:
      'Browser-based 2D keyframing, character rigging, and video rendering.',
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FFFFFF' },
    { media: '(prefers-color-scheme: dark)', color: '#0E1018' },
  ],
  width: 'device-width',
  initialScale: 1,
};

// Inline anti-flash script executed synchronously before initial paint
const themeInitScript = `
(function() {
  try {
    var stored = localStorage.getItem('theme');
    if (stored === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.setAttribute('data-theme', 'dark');
      document.documentElement.style.colorScheme = 'dark';
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.setAttribute('data-theme', 'light');
      document.documentElement.style.colorScheme = 'light';
    }
  } catch (e) {
    document.documentElement.classList.remove('dark');
    document.documentElement.setAttribute('data-theme', 'light');
    document.documentElement.style.colorScheme = 'light';
  }
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="scroll-smooth" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700;12..96,800&family=Figtree:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
