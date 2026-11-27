import { Outlet } from 'react-router-dom';
import { Navbar } from './Navbar';
import { ToastContainer } from '../notifications/ToastContainer';

export function Layout() {
  return (
    <div className="flex min-h-screen flex-col bg-zinc-950 text-zinc-100">
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <Outlet />
      </main>
      <footer className="border-t border-zinc-900 py-6 text-center text-xs text-zinc-500">
        GameDevClub • Centro de Desenvolvimento de Games (CDG) — Inatel
      </footer>
      <ToastContainer />
    </div>
  );
}