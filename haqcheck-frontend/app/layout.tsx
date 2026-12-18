import type { Metadata } from 'next';
import './globals.css';
import Navbar from '@/components/Navbar';
export const metadata: Metadata = { title: 'HaqCheck AI | Understand your documents', description: 'Consumer rights and document assistant for Pakistan' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><Navbar /><main>{children}</main></body></html>;
}
