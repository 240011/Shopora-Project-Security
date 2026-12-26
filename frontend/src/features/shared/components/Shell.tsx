import { ReactNode } from 'react';
import { Header } from './Header';
import { Footer } from './Footer';

export function Shell({ children }: { children: ReactNode }) {
  return (
    <>
      <Header />
      <main className="min-h-[65vh]">{children}</main>
      <Footer />
    </>
  );
}