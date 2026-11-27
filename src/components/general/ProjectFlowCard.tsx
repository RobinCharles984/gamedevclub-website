import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  EyeOff,
  FolderOpen,
  Gamepad2,
  Lock,
  MessageSquareText,
  Upload,
} from 'lucide-react';
import type { GameThread, Group, WeeklyHandoff } from '../../types/database';

interface ProjectFlowCardProps {
  thread: GameThread;
  handoffs: WeeklyHandoff[];
  groupMap: Map<string, Group>;
  engineName: string;
  isAdmin: boolean;
  userGroupId?: string;
  onOpenSubmit: (
    handoff: WeeklyHandoff,
    threadTitle: string,
    threadCoverUrl: string | null
  ) => void;
}

function buildDownloadUrl(rawUrl: string, suggestedName: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.pathname.includes('/storage/v1/object/public/')) {
      parsed.searchParams.set('download', suggestedName);
      return parsed.toString();
    }
    return rawUrl;
  } catch {
    return rawUrl;
  }
}

function sanitizeFileBase(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
}

export function ProjectFlowCard({
  thread,
  handoffs,
  groupMap,
  engineName,
  isAdmin,
  userGroupId,
  onOpenSubmit,
}: ProjectFlowCardProps) {
  const sorted = [...handoffs].sort((a, b) => a.week_number - b.week_number);
  const deliveredCount = sorted.filter((h) => Boolean(h.submitted_at)).length;

  return (
    <article className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
      {/* Cabeçalho do projeto com thumbnail */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/80 pb-4">
        <div className="flex items-center gap-3.5">
          {thread.cover_url ? (
            <img
              src={thread.cover_url}
              alt={`Thumbnail de ${thread.initial_title}`}
              className="h-16 w-28 shrink-0 rounded-xl border border-zinc-800 object-cover sm:h-20 sm:w-36"
            />
          ) : (
            <div className="flex h-16 w-28 shrink-0 items-center justify-center rounded-xl border border-dashed border-zinc-800 bg-zinc-950/80 text-zinc-600 sm:h-20 sm:w-36">
              <Gamepad2 className="h-6 w-6" />
            </div>
          )}

          <div>
            <h3 className="text-base font-bold tracking-tight text-zinc-100">
              {thread.initial_title}
            </h3>
            <p className="mt-0.5 text-xs text-zinc-400">
              {sorted.length} rodada(s) • {deliveredCount} entrega(s) concluída(s)
            </p>
          </div>
        </div>

        <span className="rounded-full border border-zinc-800 bg-zinc-950 px-3 py-1 text-[11px] font-medium text-zinc-400">
          Engine: <strong className="text-zinc-200">{engineName}</strong>
        </span>
      </div>

      {/* Fluxo horizontal/responsivo das semanas */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-stretch lg:overflow-x-auto lg:pb-2">
        {sorted.map((handoff, index) => {
          const ownerGroup = groupMap.get(handoff.group_id);
          const nextGroup = handoff.passed_to_group_id
            ? groupMap.get(handoff.passed_to_group_id)
            : undefined;

          const isOwnerGroup = Boolean(userGroupId && userGroupId === handoff.group_id);
          const isRecipientGroup = Boolean(
            userGroupId && userGroupId === handoff.passed_to_group_id
          );
          const canSubmit = isAdmin || isOwnerGroup;
          const canAccessFiles =
            handoff.allow_open_project || isAdmin || isOwnerGroup || isRecipientGroup;

          const hasAnyDelivery = Boolean(
            handoff.project_file_url || handoff.external_url || handoff.submitted_at
          );

          const isThemeMasked = handoff.is_theme_hidden && !handoff.theme;
          const ext = handoff.file_format ?? '.yyz';
          const suggestedFileName = `${sanitizeFileBase(thread.initial_title)}_sem${handoff.week_number}${ext}`;

          return (
            <div key={handoff.id} className="flex flex-col lg:flex-row lg:items-center">
              <div
                className={`flex w-full flex-col justify-between rounded-xl border p-4 lg:w-80 lg:shrink-0 ${
                  isOwnerGroup
                    ? 'border-violet-500/50 bg-violet-950/15'
                    : 'border-zinc-800 bg-zinc-950/75'
                }`}
              >
                <div>
                  {/* Semana + status */}
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <span className="rounded-md bg-zinc-900 px-2 py-0.5 text-[11px] font-semibold text-zinc-300 ring-1 ring-zinc-800">
                      Semana {handoff.week_number}
                    </span>

                    {hasAnyDelivery ? (
                      <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Entregue
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-[11px] font-medium text-amber-400">
                        <Clock className="h-3.5 w-3.5" />
                        Em andamento
                      </span>
                    )}
                  </div>

                  {/* Grupo dono da semana */}
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: ownerGroup?.accent_color ?? '#8b5cf6' }}
                    />
                    <span className="truncate text-sm font-semibold text-zinc-100">
                      {ownerGroup?.name ?? 'Grupo'}
                    </span>
                    {isOwnerGroup && (
                      <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-semibold text-violet-300">
                        Seu grupo
                      </span>
                    )}
                  </div>

                  {/* Tema da semana (público, secreto visível ou oculto) */}
                  <div
                    className={`mt-2.5 rounded-lg border px-3 py-2 ${
                      isThemeMasked
                        ? 'border-zinc-800/80 bg-zinc-900/40'
                        : handoff.is_theme_hidden
                          ? 'border-amber-500/30 bg-amber-500/10'
                          : 'border-zinc-800/80 bg-zinc-900/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                        Tema
                      </span>
                      {handoff.is_theme_hidden && !isThemeMasked && (
                        <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                          <EyeOff className="h-2.5 w-2.5" />
                          Secreto
                        </span>
                      )}
                    </div>

                    {isThemeMasked ? (
                      <p className="mt-1 flex items-center gap-1.5 text-xs italic text-zinc-500">
                        <EyeOff className="h-3.5 w-3.5 shrink-0" />
                        Tema oculto — visível apenas para o grupo
                      </p>
                    ) : (
                      <p className="mt-0.5 text-xs font-medium text-zinc-200">
                        {handoff.theme}
                      </p>
                    )}
                  </div>

                  {/* Notas de passagem */}
                  {handoff.notes && (
                    <div className="mt-2.5 flex items-start gap-1.5 text-xs text-zinc-400">
                      <MessageSquareText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-500" />
                      <p className="line-clamp-3 leading-relaxed">{handoff.notes}</p>
                    </div>
                  )}

                  {/* Repasse e data */}
                  <div className="mt-3 space-y-1 text-[11px] text-zinc-500">
                    {nextGroup && (
                      <div className="flex items-center gap-1.5">
                        <ArrowRight className="h-3.5 w-3.5 text-violet-400" />
                        <span>Passado para:</span>
                        <span className="inline-flex items-center gap-1 font-medium text-zinc-300">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: nextGroup.accent_color }}
                          />
                          {nextGroup.name}
                        </span>
                      </div>
                    )}

                    {handoff.submitted_at && (
                      <div className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-zinc-500" />
                        <span>
                          Enviado em{' '}
                          {new Date(handoff.submitted_at).toLocaleString('pt-BR', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Ações do card */}
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-zinc-800/80 pt-3">
                  {handoff.project_file_url && canAccessFiles && (
                    <a
                      href={buildDownloadUrl(handoff.project_file_url, suggestedFileName)}
                      download={suggestedFileName}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600/20 px-3 py-1.5 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/40 transition hover:bg-emerald-600/30"
                      title={
                        handoff.allow_open_project
                          ? `Baixar ${ext} para abrir na engine ${engineName}`
                          : 'Acesso restrito ao grupo/repasse'
                      }
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      {handoff.allow_open_project
                        ? `Abrir (${ext})`
                        : `Baixar (${ext})`}
                    </a>
                  )}

                  {handoff.external_url && canAccessFiles && (
                    <a
                      href={handoff.external_url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-violet-500 hover:text-violet-300"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Link
                    </a>
                  )}

                  {(handoff.project_file_url || handoff.external_url) && !canAccessFiles && (
                    <span className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                      <Lock className="h-3.5 w-3.5" />
                      Arquivo fechado ao público
                    </span>
                  )}

                  {canSubmit && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenSubmit(handoff, thread.initial_title, thread.cover_url)
                      }
                      className="flex items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-500"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {hasAnyDelivery ? 'Atualizar' : 'Entregar'}
                    </button>
                  )}
                </div>
              </div>

              {/* Conector visual entre semanas */}
              {index < sorted.length - 1 && (
                <div className="flex items-center justify-center py-1 text-zinc-600 lg:px-2 lg:py-0">
                  <ArrowRight className="h-5 w-5 rotate-90 lg:rotate-0" />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </article>
  );
}