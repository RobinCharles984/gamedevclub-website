import {
  Calendar,
  Clock,
  ExternalLink,
  FolderOpen,
  Gamepad2,
  Newspaper,
  Shield,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import type { Group, Member, Post, Semester, WeeklyHandoff } from '../../types/database';

interface PostCardProps {
  post: Post;
  semester?: Semester;
  authorMember?: Member;
  authorGroup?: Group;
  creditedGroups: Group[];
  latestOpenableHandoff?: WeeklyHandoff;
  canDelete: boolean;
  onDelete: (post: Post) => void;
}

const CATEGORY_META = {
  gamejam: {
    label: 'GameJam',
    icon: Trophy,
    badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
    fallbackGradient: 'from-amber-950/60 via-zinc-900 to-zinc-950',
  },
  release: {
    label: 'Jogo Publicado',
    icon: Gamepad2,
    badgeClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
    fallbackGradient: 'from-violet-950/60 via-zinc-900 to-zinc-950',
  },
  news: {
    label: 'Notícia',
    icon: Newspaper,
    badgeClass: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
    fallbackGradient: 'from-sky-950/50 via-zinc-900 to-zinc-950',
  },
} as const;

function getEventCountdown(isoDate: string): { label: string; isPast: boolean } {
  const diffMs = new Date(isoDate).getTime() - Date.now();
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  if (diffMs < 0) {
    return { label: 'Evento encerrado', isPast: true };
  }
  if (diffDays <= 1) {
    return { label: 'Começa hoje / amanhã', isPast: false };
  }
  return { label: `Faltam ${diffDays} dias`, isPast: false };
}

function buildDownloadUrl(rawUrl: string, fileName: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.pathname.includes('/storage/v1/object/public/')) {
      parsed.searchParams.set('download', fileName);
      return parsed.toString();
    }
    return rawUrl;
  } catch {
    return rawUrl;
  }
}

export function PostCard({
  post,
  semester,
  authorMember,
  authorGroup,
  creditedGroups,
  latestOpenableHandoff,
  canDelete,
  onDelete,
}: PostCardProps) {
  const meta = CATEGORY_META[post.category];
  const CategoryIcon = meta.icon;
  const countdown = post.event_date ? getEventCountdown(post.event_date) : null;

  const projectExt = latestOpenableHandoff?.file_format ?? '.yyz';
  const safeBase = post.title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .toLowerCase();

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/70 transition hover:border-zinc-700">
      {/* Capa ou banner gradiente */}
      <div className="relative h-44 w-full overflow-hidden border-b border-zinc-800/80 bg-zinc-950">
        {post.cover_url ? (
          <img
            src={post.cover_url}
            alt={post.title}
            className="h-full w-full object-cover"
          />
        ) : (
          <div
            className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${meta.fallbackGradient}`}
          >
            <CategoryIcon className="h-11 w-11 text-zinc-600/80" />
          </div>
        )}

        {/* Badges sobre a imagem */}
        <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-md ${meta.badgeClass}`}
          >
            <CategoryIcon className="h-3 w-3" />
            {meta.label}
          </span>

          {semester && (
            <span className="rounded-full border border-zinc-700/80 bg-zinc-950/80 px-2.5 py-0.5 text-[11px] font-medium text-zinc-200 backdrop-blur-md">
              {semester.name} • {semester.engine}
            </span>
          )}
        </div>

        {canDelete && (
          <button
            type="button"
            onClick={() => onDelete(post)}
            className="absolute top-3 right-3 rounded-lg bg-zinc-950/80 p-1.5 text-zinc-400 backdrop-blur-md transition hover:bg-red-600 hover:text-white"
            title="Excluir publicação"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Corpo */}
      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          {/* Autor e data */}
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
            {post.is_admin ? (
              <span className="inline-flex items-center gap-1 font-semibold text-violet-300">
                <Shield className="h-3.5 w-3.5" />
                Oficial CDG / Admin
              </span>
            ) : authorMember ? (
              <span className="inline-flex items-center gap-1.5">
                {authorGroup && (
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: authorGroup.accent_color }}
                  />
                )}
                <strong className="text-zinc-200">{authorMember.name}</strong>
                {authorGroup && <span className="text-zinc-500">({authorGroup.name})</span>}
              </span>
            ) : (
              <span>Integrante do clube</span>
            )}

            <span className="text-zinc-500">
              {new Date(post.created_at).toLocaleDateString('pt-BR', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              })}
            </span>
          </div>

          <h3 className="text-base font-bold leading-snug text-zinc-100">{post.title}</h3>

          <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-zinc-400">
            {post.content}
          </p>

          {/* Data de GameJam */}
          {post.event_date && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs">
              <span className="flex items-center gap-1.5 font-medium text-amber-200">
                <Calendar className="h-3.5 w-3.5 text-amber-400" />
                {new Date(post.event_date).toLocaleString('pt-BR', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
              {countdown && (
                <span
                  className={`flex items-center gap-1 text-[11px] font-semibold ${
                    countdown.isPast ? 'text-zinc-400' : 'text-amber-300'
                  }`}
                >
                  <Clock className="h-3 w-3" />
                  {countdown.label}
                </span>
              )}
            </div>
          )}

          {/* Créditos automáticos de todos os grupos da linhagem */}
          {creditedGroups.length > 0 && (
            <div className="mt-3.5 rounded-xl border border-zinc-800/90 bg-zinc-950/70 p-3">
              <span className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                <Users className="h-3 w-3 text-violet-400" />
                Grupos que desenvolveram este jogo
              </span>
              <div className="flex flex-wrap gap-1.5">
                {creditedGroups.map((group) => (
                  <span
                    key={group.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-0.5 text-[11px] font-medium text-zinc-200"
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: group.accent_color }}
                    />
                    {group.name}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Botões de ação */}
        {(post.external_link || latestOpenableHandoff?.project_file_url) && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-zinc-800/80 pt-3.5">
            {post.external_link && (
              <a
                href={post.external_link}
                target="_blank"
                rel="noreferrer"
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-violet-500"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {post.category === 'gamejam'
                  ? 'Acessar GameJam'
                  : post.category === 'release'
                    ? 'Jogar / Ver Página'
                    : 'Abrir Link'}
              </a>
            )}

            {latestOpenableHandoff?.project_file_url && (
              <a
                href={buildDownloadUrl(
                  latestOpenableHandoff.project_file_url,
                  `${safeBase || 'projeto'}${projectExt}`
                )}
                download={`${safeBase || 'projeto'}${projectExt}`}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600/20 px-3.5 py-2 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/40 transition hover:bg-emerald-600/30"
                title="Baixar arquivo do projeto para abrir na engine"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                Abrir ({projectExt})
              </a>
            )}
          </div>
        )}
      </div>
    </article>
  );
}