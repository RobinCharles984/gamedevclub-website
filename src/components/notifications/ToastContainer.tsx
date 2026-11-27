import { useNavigate } from 'react-router-dom';
import {
  BellOff,
  Gamepad2,
  MessageSquare,
  Newspaper,
  Shield,
  Trophy,
  VolumeX,
  X,
} from 'lucide-react';
import { useNotifications } from '../../contexts/NotificationContext';
import type { PostCategory } from '../../types/database';

const POST_TOAST_STYLE: Record<
  PostCategory,
  {
    label: string;
    icon: typeof Trophy;
    borderClass: string;
    iconColor: string;
    badgeClass: string;
  }
> = {
  gamejam: {
    label: 'Nova GameJam',
    icon: Trophy,
    borderClass: 'border-amber-500/45',
    iconColor: '#fbbf24',
    badgeClass: 'text-amber-300',
  },
  release: {
    label: 'Novo Jogo Publicado',
    icon: Gamepad2,
    borderClass: 'border-emerald-500/45',
    iconColor: '#34d399',
    badgeClass: 'text-emerald-300',
  },
  news: {
    label: 'Nova Notícia',
    icon: Newspaper,
    borderClass: 'border-sky-500/45',
    iconColor: '#38bdf8',
    badgeClass: 'text-sky-300',
  },
};

export function ToastContainer() {
  const navigate = useNavigate();
  const {
    toasts,
    dismissToast,
    toggleMuteSender,
    toggleAlertsMuted,
    markPostsAsRead,
  } = useNotifications();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5"
    >
      {toasts.map((toast) => {
        if (toast.kind === 'post') {
          const style = POST_TOAST_STYLE[toast.category];
          const PostIcon = style.icon;

          const openPublications = () => {
            dismissToast(toast.id);
            markPostsAsRead();
            navigate('/publicacoes');
          };

          return (
            <div
              key={toast.id}
              className={`pointer-events-auto overflow-hidden rounded-2xl border bg-zinc-900/95 shadow-2xl shadow-black/60 backdrop-blur-md ${style.borderClass}`}
            >
              <div className="flex items-start gap-3 p-3.5">
                <button
                  type="button"
                  onClick={openPublications}
                  className="flex min-w-0 flex-1 items-start gap-3 text-left"
                >
                  <div
                    className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-950 ring-1 ring-zinc-800"
                    style={{ color: style.iconColor }}
                  >
                    <PostIcon className="h-4 w-4" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className={`text-[10px] font-bold uppercase tracking-wider ${style.badgeClass}`}>
                        {style.label}
                      </span>
                      <span className="truncate text-[10px] text-zinc-500">
                        • {toast.authorName}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs font-bold text-zinc-100">
                      {toast.title}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-zinc-400">
                      {toast.preview}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  className="rounded-lg p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200"
                  aria-label="Fechar notificação"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-800/80 bg-zinc-950/60 px-3.5 py-1.5">
                <button
                  type="button"
                  onClick={openPublications}
                  className={`text-[11px] font-semibold hover:underline ${style.badgeClass}`}
                >
                  Ver em Publicações
                </button>

                {toast.senderKey ? (
                  <button
                    type="button"
                    onClick={() => toggleMuteSender(toast.senderKey!)}
                    className="inline-flex items-center gap-1 text-[11px] text-zinc-500 transition hover:text-amber-300"
                  >
                    <VolumeX className="h-3 w-3" />
                    Silenciar autor
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={toggleAlertsMuted}
                    className="inline-flex items-center gap-1 text-[11px] text-zinc-500 transition hover:text-amber-300"
                  >
                    <BellOff className="h-3 w-3" />
                    Silenciar alertas
                  </button>
                )}
              </div>
            </div>
          );
        }

        // Toast de mensagem da Recreação
        const openConversation = () => {
          dismissToast(toast.id);
          navigate('/recreacao', {
            state: {
              target: toast.target,
              semesterId: toast.semesterId,
            },
          });
        };

        return (
          <div
            key={toast.id}
            className="pointer-events-auto overflow-hidden rounded-2xl border border-violet-500/40 bg-zinc-900/95 shadow-2xl shadow-black/60 backdrop-blur-md"
          >
            <div className="flex items-start gap-3 p-3.5">
              <button
                type="button"
                onClick={openConversation}
                className="flex min-w-0 flex-1 items-start gap-3 text-left"
              >
                <div
                  className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-950 ring-1 ring-zinc-800"
                  style={{ color: toast.accentColor }}
                >
                  {toast.senderIsAdmin ? (
                    <Shield className="h-4 w-4" />
                  ) : (
                    <MessageSquare className="h-4 w-4" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-bold text-zinc-100">
                      {toast.senderName}
                    </span>
                    <span className="truncate text-[10px] font-medium text-violet-300">
                      • {toast.channelLabel}
                    </span>
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-xs text-zinc-400">
                    {toast.preview}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="rounded-lg p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200"
                aria-label="Fechar notificação"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-between border-t border-zinc-800/80 bg-zinc-950/60 px-3.5 py-1.5">
              <button
                type="button"
                onClick={openConversation}
                className="text-[11px] font-semibold text-violet-400 hover:text-violet-300"
              >
                Abrir conversa
              </button>

              <button
                type="button"
                onClick={() => toggleMuteSender(toast.senderKey)}
                className="inline-flex items-center gap-1 text-[11px] text-zinc-500 transition hover:text-amber-300"
              >
                <VolumeX className="h-3 w-3" />
                Silenciar usuário
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}