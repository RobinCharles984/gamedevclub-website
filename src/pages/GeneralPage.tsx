import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Cpu,
  Gamepad2,
  GitBranch,
  Info,
  Loader2,
  Search,
  Sparkles,
  Upload,
  Users,
  EyeOff,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import type {
  GameThread,
  Group,
  Member,
  Semester,
  WeeklyHandoff,
} from '../types/database';
import { ProjectFlowCard } from '../components/general/ProjectFlowCard';
import { SubmitHandoffModal } from '../components/general/SubmitHandoffModal';

export function GeneralPage() {
  const { session } = useAuth();

  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [selectedSemesterId, setSelectedSemesterId] = useState<string>('');
  const [groups, setGroups] = useState<Group[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [threads, setThreads] = useState<GameThread[]>([]);
  const [handoffs, setHandoffs] = useState<WeeklyHandoff[]>([]);

  const [loadingSemesters, setLoadingSemesters] = useState(true);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filtros
  const [searchQuery, setSearchQuery] = useState('');
  const [filterGroupId, setFilterGroupId] = useState<string>('all');

  // Modal de entrega
  const [modalTarget, setModalTarget] = useState<{
    handoff: WeeklyHandoff;
    threadTitle: string;
    threadCoverUrl: string | null;
    } | null>(null);

  const loadSemesters = useCallback(async () => {
    setLoadingSemesters(true);
    const { data, error: semErr } = await supabase
      .from('semesters')
      .select('*')
      .order('created_at', { ascending: false });

    if (semErr) {
      setError(semErr.message);
      setLoadingSemesters(false);
      return;
    }

    const list = (data ?? []) as Semester[];
    setSemesters(list);

    setSelectedSemesterId((prev) => {
      if (prev && list.some((s) => s.id === prev)) return prev;
      const active = list.find((s) => s.is_active) ?? list[0];
      return active?.id ?? '';
    });

    setLoadingSemesters(false);
  }, []);

  const loadSemesterDetails = useCallback(async (semesterId: string) => {
    if (!semesterId) return;
    setLoadingDetails(true);
    setError(null);

    try {
      const [{ data: gData, error: gErr }, { data: tData, error: tErr }] =
        await Promise.all([
          supabase
            .from('groups')
            .select('*')
            .eq('semester_id', semesterId)
            .order('created_at', { ascending: true }),
          supabase
            .from('game_threads')
            .select('*')
            .eq('semester_id', semesterId)
            .order('created_at', { ascending: true }),
        ]);

      if (gErr) throw gErr;
      if (tErr) throw tErr;

      const typedGroups = (gData ?? []) as Group[];
      const typedThreads = (tData ?? []) as GameThread[];
      setGroups(typedGroups);
      setThreads(typedThreads);

      const groupIds = typedGroups.map((g) => g.id);
      const threadIds = typedThreads.map((t) => t.id);

      const [membersRes, handoffsRes] = await Promise.all([
        groupIds.length > 0
          ? supabase
              .from('members')
              .select('*')
              .in('group_id', groupIds)
              .eq('is_active', true)
              .order('name', { ascending: true })
          : Promise.resolve({ data: [], error: null }),
        threadIds.length > 0
          ? supabase
              .from('weekly_handoffs_safe')
              .select('*')
              .in('thread_id', threadIds)
              .order('week_number', { ascending: true })
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (membersRes.error) throw membersRes.error;
      if (handoffsRes.error) throw handoffsRes.error;

      setMembers((membersRes.data ?? []) as Member[]);
      setHandoffs((handoffsRes.data ?? []) as WeeklyHandoff[]);
    } catch (err) {
      const msg =
        typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Erro ao carregar dados do semestre.';
      setError(msg);
    } finally {
      setLoadingDetails(false);
    }
  }, []);

  useEffect(() => {
    void loadSemesters();
  }, [loadSemesters]);

  useEffect(() => {
    if (!selectedSemesterId) return;
    setFilterGroupId('all');
    void loadSemesterDetails(selectedSemesterId);

    // Atualização automática quando algum grupo envia ou edita uma entrega
    const channel = supabase
      .channel(`handoffs-semester-${selectedSemesterId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'weekly_handoffs' },
        () => {
          void loadSemesterDetails(selectedSemesterId);
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [selectedSemesterId, loadSemesterDetails]);

  const selectedSemester = useMemo(
    () => semesters.find((s) => s.id === selectedSemesterId),
    [semesters, selectedSemesterId]
  );

  const groupMap = useMemo(
    () => new Map(groups.map((g) => [g.id, g])),
    [groups]
  );

  const handoffsByThread = useMemo(() => {
    const map = new Map<string, WeeklyHandoff[]>();
    for (const h of handoffs) {
      const current = map.get(h.thread_id) ?? [];
      current.push(h);
      map.set(h.thread_id, current);
    }
    return map;
  }, [handoffs]);

  // Destaque da tarefa mais recente do grupo do integrante logado
  const currentMemberAssignment = useMemo(() => {
    if (session.role !== 'member' || !session.member) return null;
    const myGroupId = session.member.group_id;
    const myHandoffs = handoffs.filter((h) => h.group_id === myGroupId);
    if (myHandoffs.length === 0) return null;

    const latest = [...myHandoffs].sort((a, b) => b.week_number - a.week_number)[0];
    const thread = threads.find((t) => t.id === latest.thread_id);
    if (!thread) return null;

    const previousHandoff = handoffs.find(
      (h) => h.thread_id === latest.thread_id && h.week_number === latest.week_number - 1
    );

    return {
      handoff: latest,
      thread,
      receivedFromGroup: previousHandoff ? groupMap.get(previousHandoff.group_id) : undefined,
      passToGroup: latest.passed_to_group_id
        ? groupMap.get(latest.passed_to_group_id)
        : undefined,
    };
  }, [session, handoffs, threads, groupMap]);

  // Filtro de projetos por busca e grupo
  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return threads.filter((thread) => {
      const threadHandoffs = handoffsByThread.get(thread.id) ?? [];

      if (
        filterGroupId !== 'all' &&
        !threadHandoffs.some(
          (h) => h.group_id === filterGroupId || h.passed_to_group_id === filterGroupId
        )
      ) {
        return false;
      }

      if (!q) return true;

      const matchTitle = thread.initial_title.toLowerCase().includes(q);
      const matchHandoff = threadHandoffs.some((h) => {
        const gName = groupMap.get(h.group_id)?.name.toLowerCase() ?? '';
        return (h.theme ?? '').toLowerCase().includes(q) || gName.includes(q);
      });

      return matchTitle || matchHandoff;
    });
  }, [threads, handoffsByThread, filterGroupId, searchQuery, groupMap]);

  if (loadingSemesters) {
    return (
      <div className="flex items-center gap-2 py-12 text-sm text-zinc-400">
        <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
        Carregando semestres do GameDevClub...
      </div>
    );
  }

  if (semesters.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/40 p-12 text-center">
        <Gamepad2 className="mx-auto h-10 w-10 text-zinc-600" />
        <h1 className="mt-3 text-lg font-semibold text-zinc-100">
          Nenhum semestre cadastrado ainda
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          O administrador ainda precisa criar o primeiro semestre no Painel Admin.
        </p>
      </div>
    );
  }

  return (
    <section className="space-y-8">
      {/* Cabeçalho e abas de semestres */}
      <div className="space-y-4 border-b border-zinc-800 pb-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
              Semestres & Fluxo de Jogos
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Acompanhe os temas de cada semana, para qual grupo cada projeto foi passado e baixe os arquivos liberados.
            </p>
          </div>

          {selectedSemester && (
            <div className="inline-flex items-center gap-2 rounded-xl border border-violet-500/30 bg-violet-500/10 px-3.5 py-2 text-xs font-semibold text-violet-200">
              <Cpu className="h-4 w-4 text-violet-400" />
              Engine do semestre: {selectedSemester.engine}
            </div>
          )}
        </div>

        {/* Abas de seleção de semestre */}
        <div className="flex flex-wrap gap-2">
          {semesters.map((semester) => {
            const isSelected = semester.id === selectedSemesterId;
            return (
              <button
                key={semester.id}
                type="button"
                onClick={() => setSelectedSemesterId(semester.id)}
                className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition ${
                  isSelected
                    ? 'bg-violet-600 text-white shadow'
                    : 'border border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-700 hover:text-zinc-100'
                }`}
              >
                <span>{semester.name}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[11px] ${
                    isSelected
                      ? 'bg-white/15 text-white'
                      : 'bg-zinc-950 text-zinc-400'
                  }`}
                >
                  {semester.engine}
                </span>
                {semester.is_active && (
                  <span
                    className="h-2 w-2 rounded-full bg-emerald-400"
                    title="Semestre atual"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* Banner de destaque para o integrante logado */}
      {currentMemberAssignment && session.member && (
        <div className="rounded-2xl border border-violet-500/40 bg-gradient-to-r from-violet-950/50 via-zinc-900 to-zinc-900 p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-violet-300">
                <Sparkles className="h-4 w-4" />
                <span>
                  Semana {currentMemberAssignment.handoff.week_number} •{' '}
                  {session.member.group_name}
                </span>
              </div>
              // No banner de destaque do integrante (onde aparece "Tema atual:"):
                <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-zinc-100">
                    Tema atual: {currentMemberAssignment.handoff.theme}
                </h2>
                {currentMemberAssignment.handoff.is_theme_hidden && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                    <EyeOff className="h-3 w-3" />
                    Oculto para outros grupos
                    </span>
                )}
                </div>
              <p className="text-xs text-zinc-400">
                Projeto:{' '}
                <strong className="text-zinc-200">
                  {currentMemberAssignment.thread.initial_title}
                </strong>
                {currentMemberAssignment.receivedFromGroup && (
                  <>
                    {' '}
                    • Recebido de{' '}
                    <strong className="text-zinc-200">
                      {currentMemberAssignment.receivedFromGroup.name}
                    </strong>
                  </>
                )}
                {currentMemberAssignment.passToGroup && (
                  <>
                    {' '}
                    • Próximo destino:{' '}
                    <strong className="text-zinc-200">
                      {currentMemberAssignment.passToGroup.name}
                    </strong>
                  </>
                )}
              </p>
            </div>

            <button
              type="button"
              onClick={() =>
                setModalTarget({
                  handoff: currentMemberAssignment.handoff,
                threadTitle: currentMemberAssignment.thread.initial_title,
                threadCoverUrl: currentMemberAssignment.thread.cover_url,
                })
              }
              className="flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500"
            >
              <Upload className="h-4 w-4" />
              {currentMemberAssignment.handoff.submitted_at
                ? 'Atualizar Entrega'
                : 'Entregar Projeto da Semana'}
            </button>
          </div>
        </div>
      )}

      {loadingDetails ? (
        <div className="flex items-center gap-2 py-8 text-sm text-zinc-400">
          <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
          Carregando grupos e projetos...
        </div>
      ) : (
        <>
          {/* Grupos do semestre */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-zinc-400">
                <Users className="h-4 w-4 text-violet-400" />
                Grupos em {selectedSemester?.name} ({groups.length})
              </h2>
              {filterGroupId !== 'all' && (
                <button
                  type="button"
                  onClick={() => setFilterGroupId('all')}
                  className="text-xs font-medium text-violet-400 hover:underline"
                >
                  Mostrar todos os grupos
                </button>
              )}
            </div>

            {groups.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
                Nenhum grupo cadastrado neste semestre.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {groups.map((group) => {
                  const groupMembers = members.filter((m) => m.group_id === group.id);
                  const isFiltered = filterGroupId === group.id;

                  return (
                    <button
                      key={group.id}
                      type="button"
                      onClick={() =>
                        setFilterGroupId((curr) => (curr === group.id ? 'all' : group.id))
                      }
                      className={`rounded-2xl border p-4 text-left transition ${
                        isFiltered
                          ? 'border-violet-500 bg-violet-950/20'
                          : 'border-zinc-800 bg-zinc-900/60 hover:border-zinc-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 truncate">
                          <span
                            className="h-3 w-3 shrink-0 rounded-full"
                            style={{ backgroundColor: group.accent_color }}
                          />
                          <span className="truncate text-sm font-semibold text-zinc-100">
                            {group.name}
                          </span>
                        </div>
                        <span className="text-[11px] text-zinc-500">
                          {groupMembers.length} dev(s)
                        </span>
                      </div>

                      <p className="mt-2 truncate text-xs text-zinc-400">
                        {groupMembers.length > 0
                          ? groupMembers.map((m) => m.name).join(', ')
                          : 'Sem integrantes ativos'}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Fluxo de projetos */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-zinc-400">
                <GitBranch className="h-4 w-4 text-violet-400" />
                Linhagem de Projetos ({filteredThreads.length})
              </h2>

              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por projeto, tema ou grupo..."
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2 pr-3 pl-9 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-violet-500"
                />
              </div>
            </div>

            {/* Dica de abertura direta na engine */}
            <div className="flex items-start gap-2.5 rounded-xl border border-zinc-800/80 bg-zinc-900/40 px-4 py-3 text-xs text-zinc-400">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
              <p>
                <strong className="text-zinc-200">Abrir direto na engine:</strong> projetos marcados como liberados baixam no formato da engine (ex: <code className="rounded bg-zinc-800 px-1 py-0.5 text-zinc-200">.yyz</code> no GameMaker). No Chrome ou Edge, clique na seta do primeiro download e marque <em>"Sempre abrir arquivos deste tipo"</em> para abrir automaticamente com 1 clique.
              </p>
            </div>

            {filteredThreads.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-800 p-10 text-center text-sm text-zinc-500">
                {threads.length === 0
                  ? 'Nenhuma rodada foi iniciada neste semestre ainda.'
                  : 'Nenhum projeto encontrado com os filtros aplicados.'}
              </div>
            ) : (
              <div className="space-y-4">
                {filteredThreads.map((thread) => (
                  <ProjectFlowCard
                    key={thread.id}
                    thread={thread}
                    handoffs={handoffsByThread.get(thread.id) ?? []}
                    groupMap={groupMap}
                    engineName={selectedSemester?.engine ?? 'Engine'}
                    isAdmin={session.role === 'admin'}
                    userGroupId={session.member?.group_id}
                    onOpenSubmit={(handoff, threadTitle, threadCoverUrl) =>
                        setModalTarget({ handoff, threadTitle, threadCoverUrl })
                    }
                />
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Modal de entrega semanal */}
      <SubmitHandoffModal
        key={modalTarget?.handoff.id ?? 'closed'}
        isOpen={Boolean(modalTarget)}
        semesterId={selectedSemesterId}
        threadTitle={modalTarget?.threadTitle ?? ''}
        threadCoverUrl={modalTarget?.threadCoverUrl ?? null}
        handoff={modalTarget?.handoff ?? null}
        groups={groups}
        onClose={() => setModalTarget(null)}
        onSaved={async () => {
            if (selectedSemesterId) {
            await loadSemesterDetails(selectedSemesterId);
            }
        }}
        />
    </section>
  );
}