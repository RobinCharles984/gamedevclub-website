import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Bell,
  BellOff,
  Gamepad2,
  Layers,
  LogIn,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Shield,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useNotifications } from '../../contexts/NotificationContext';
import { AccessModal } from '../auth/AccessModal';

const navLinkBase =
  'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition';

function NavBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-violet-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
      {count > 99 ? '99+' : count}
    </span>
  );
}

export function Navbar() {
  const { session, loading, logout } = useAuth();
  const {
    unreadPostsCount,
    totalUnreadChat,
    alertsMuted,
    toggleAlertsMuted,
    mutedSenderKeys,
  } = useNotifications();

  const [modalOpen, setModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const canUseChat = session.role === 'member' || session.role === 'admin';
  const totalMobileBadges = unreadPostsCount + (canUseChat ? totalUnreadChat : 0);

  const navItems = [
    { to: '/', label: 'Geral', icon: Layers, end: true, badge: 0 },
    {
      to: '/publicacoes',
      label: 'Publicações',
      icon: Megaphone,
      end: false,
      badge: unreadPostsCount,
    },
    {
      to: '/recreacao',
      label: 'Recreação',
      icon: MessageSquare,
      end: false,
      badge: canUseChat ? totalUnreadChat : 0,
    },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          {/* Logo */}
          <NavLink to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-600/20 text-violet-400 ring-1 ring-violet-500/40">
              <Gamepad2 className="h-5 w-5" />
            </div>
            <div className="leading-tight">
              <span className="block text-sm font-bold tracking-tight text-zinc-100">
                GameDevClub
              </span>
              <span className="block text-[11px] font-medium text-zinc-500">
                CDG • Inatel
              </span>
            </div>
          </NavLink>

          {/* Links Desktop */}
          <nav className="hidden items-center gap-1 md:flex">
            {navItems.map(({ to, label, icon: Icon, end, badge }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `${navLinkBase} ${
                    isActive
                      ? 'bg-zinc-800/90 text-zinc-100'
                      : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
                <NavBadge count={badge} />
              </NavLink>
            ))}

            {session.role === 'admin' && (
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `${navLinkBase} ${
                    isActive
                      ? 'bg-violet-600/20 text-violet-300 ring-1 ring-violet-500/40'
                      : 'text-violet-400 hover:bg-violet-500/10'
                  }`
                }
              >
                <Shield className="h-4 w-4" />
                Admin
              </NavLink>
            )}
          </nav>

          {/* Controle de alertas + Status do Usuário + Botão Mobile */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleAlertsMuted}
              className={`relative flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                alertsMuted
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                  : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:text-white'
              }`}
              title={
                alertsMuted
                  ? 'Alertas sonoros e visuais silenciados — clique para reativar'
                  : mutedSenderKeys.length > 0
                    ? `Alertas ativos (${mutedSenderKeys.length} usuário(s) silenciado(s))`
                    : 'Alertas sonoros e visuais ativos — clique para silenciar'
              }
            >
              {alertsMuted ? (
                <BellOff className="h-3.5 w-3.5" />
              ) : (
                <Bell className="h-3.5 w-3.5" />
              )}
              <span className="hidden lg:inline">
                {alertsMuted ? 'Silenciado' : 'Alertas'}
              </span>
              {!alertsMuted && mutedSenderKeys.length > 0 && (
                <span
                  className="h-1.5 w-1.5 rounded-full bg-amber-400"
                  title={`${mutedSenderKeys.length} usuário(s) silenciado(s)`}
                />
              )}
            </button>

            {loading ? (
              <div className="h-8 w-24 animate-pulse rounded-lg bg-zinc-800" />
            ) : session.role === 'admin' ? (
              <div className="flex items-center gap-2">
                <span className="hidden items-center gap-1.5 rounded-full border border-violet-500/40 bg-violet-500/15 px-3 py-1 text-xs font-semibold text-violet-300 sm:inline-flex">
                  <Shield className="h-3.5 w-3.5" />
                  Admin
                </span>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-white"
                  title="Sair"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sair</span>
                </button>
              </div>
            ) : session.role === 'member' && session.member ? (
              <div className="flex items-center gap-2">
                <div className="hidden items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1 sm:flex">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: session.member.accent_color }}
                  />
                  <span className="text-xs font-medium text-zinc-200">
                    {session.member.member_name}
                  </span>
                  <span className="text-xs text-zinc-500">
                    • {session.member.group_name}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-white"
                  title="Sair da sessão"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sair</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="flex items-center gap-2 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-violet-500"
              >
                <LogIn className="h-3.5 w-3.5" />
                Entrar
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="relative rounded-lg p-2 text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-100 md:hidden"
              aria-label="Abrir menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              {!mobileMenuOpen && totalMobileBadges > 0 && (
                <span className="absolute top-1 right-1 h-2.5 w-2.5 rounded-full bg-violet-500 ring-2 ring-zinc-950" />
              )}
            </button>
          </div>
        </div>

        {/* Menu Mobile */}
        {mobileMenuOpen && (
          <div className="border-t border-zinc-800 bg-zinc-950 px-4 py-3 md:hidden">
            {session.role === 'member' && session.member && (
              <div className="mb-3 flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: session.member.accent_color }}
                />
                <span className="font-medium text-zinc-100">
                  {session.member.member_name}
                </span>
                <span className="text-zinc-500">• {session.member.group_name}</span>
              </div>
            )}

            <nav className="flex flex-col gap-1">
              {navItems.map(({ to, label, icon: Icon, end, badge }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `${navLinkBase} justify-between ${
                      isActive
                        ? 'bg-zinc-800 text-zinc-100'
                        : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                    }`
                  }
                >
                  <span className="flex items-center gap-2">
                    <Icon className="h-4 w-4" />
                    {label}
                  </span>
                  <NavBadge count={badge} />
                </NavLink>
              ))}

              {session.role === 'admin' && (
                <NavLink
                  to="/admin"
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `${navLinkBase} ${
                      isActive
                        ? 'bg-violet-600/20 text-violet-300'
                        : 'text-violet-400 hover:bg-violet-500/10'
                    }`
                  }
                >
                  <Shield className="h-4 w-4" />
                  Admin
                </NavLink>
              )}
            </nav>
          </div>
        )}
      </header>

      <AccessModal isOpen={modalOpen} onClose={() => setModalOpen(false)} />
    </>
  );
}