import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Literature Review Generator',
  description: 'AI-assisted academic literature review pipeline',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
