import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  Plus,
  Save,
  Shuffle,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type { GameThread, Group, WeeklyHandoff } from '../../types/database';

interface RoundsTabProps {
  semesterId: string;
}

interface DraftEdit {
  theme: string;
  is_theme_hidden: boolean;
  passed_to_group_id: string;
}

const MAX_COVER_BYTES = 5 * 1024 * 1024; // 5 MB

function getErrorMessage(err: unknown, fallback: string): string {
  if (typeof err === 'object' && err !== null && 'message' in err) {
    return String((err as { message: unknown }).message);
  }
  return fallback;
}

export function RoundsTab({ semesterId }: RoundsTabProps) {
  const [groups, setGroups] = useState<Group[]>([]);
  const [threads, setThreads] = useState<GameThread[]>([]);
  const [handoffs, setHandoffs] = useState<WeeklyHandoff[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  // Filtro de semana
  const [selectedWeek, setSelectedWeek] = useState<number>(1);

  // Edições inline por handoff.id
  const [edits, setEdits] = useState<Record<string, DraftEdit>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [uploadingCoverThreadId, setUploadingCoverThreadId] = useState<string | null>(null);

  // Form manual para nova thread
  const [newThreadTitle, setNewThreadTitle] = useState('');
  const [newThreadGroupId, setNewThreadGroupId] = useState('');
  const [newThreadTheme, setNewThreadTheme] = useState('');
  const [newThreadHidden, setNewThreadHidden] = useState(false);

  const groupMap = useMemo(
    () => new Map(groups.map((g) => [g.id, g])),
    [groups]
  );

  const threadMap = useMemo(
    () => new Map(threads.map((t) => [t.id, t])),
    [threads]
  );

  const weeks = useMemo(() => {
    const unique = Array.from(new Set(handoffs.map((h) => h.week_number))).sort(
      (a, b) => a - b
    );
    return unique.length > 0 ? unique : [1];
  }, [handoffs]);

  const loadData = useCallback(async () => {
    setLoading(true);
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

      if (typedGroups.length > 0 && !newThreadGroupId) {
        setNewThreadGroupId(typedGroups[0].id);
      }

      if (typedThreads.length === 0) {
        setHandoffs([]);
        return;
      }

      const { data: hData, error: hErr } = await supabase
        .from('weekly_handoffs')
        .select('*')
        .in(
          'thread_id',
          typedThreads.map((t) => t.id)
        )
        .order('week_number', { ascending: true })
        .order('created_at', { ascending: true });

      if (hErr) throw hErr;
      const typedHandoffs = (hData ?? []) as WeeklyHandoff[];
      setHandoffs(typedHandoffs);

      const nextEdits: Record<string, DraftEdit> = {};
      for (const h of typedHandoffs) {
        nextEdits[h.id] = {
          theme: h.theme ?? '',
          is_theme_hidden: Boolean(h.is_theme_hidden),
          passed_to_group_id: h.passed_to_group_id ?? '',
        };
      }
      setEdits(nextEdits);
    } catch (err) {
      setError(getErrorMessage(err, 'Erro ao carregar rodadas.'));
    } finally {
      setLoading(false);
    }
  }, [semesterId, newThreadGroupId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!weeks.includes(selectedWeek)) {
      setSelectedWeek(weeks[weeks.length - 1]);
    }
  }, [weeks, selectedWeek]);

  async function handleBootstrapWeekOne() {
    if (groups.length < 2) {
      setError('Crie pelo menos 2 grupos na aba "Grupos & Integrantes" antes de iniciar.');
      return;
    }

    setBusyAction(true);
    setError(null);
    try {
      const threadsPayload = groups.map((g, idx) => ({
        semester_id: semesterId,
        initial_title: `Projeto #${idx + 1} (${g.name})`,
      }));

      const { data: createdThreads, error: tErr } = await supabase
        .from('game_threads')
        .insert(threadsPayload)
        .select('*');

      if (tErr) throw tErr;

      const handoffsPayload = (createdThreads as GameThread[]).map((thread, idx) => ({
        thread_id: thread.id,
        week_number: 1,
        group_id: groups[idx].id,
        theme: 'Definir tema da semana 1',
        is_theme_hidden: false,
        passed_to_group_id: groups[(idx + 1) % groups.length].id,
      }));

      const { error: hErr } = await supabase
        .from('weekly_handoffs')
        .insert(handoffsPayload);

      if (hErr) throw hErr;

      setSelectedWeek(1);
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Erro ao inicializar Semana 1.'));
    } finally {
      setBusyAction(false);
    }
  }

  async function handleGenerateNextWeek() {
    if (groups.length < 2 || handoffs.length === 0) return;

    const latestWeek = Math.max(...weeks);
    const prevWeekHandoffs = handoffs.filter((h) => h.week_number === latestWeek);
    const nextWeek = latestWeek + 1;

    setBusyAction(true);
    setError(null);
    try {
      const newRows = prevWeekHandoffs.map((prev, idx) => {
        const currentGroupId =
          prev.passed_to_group_id ??
          groups[(groups.findIndex((g) => g.id === prev.group_id) + 1) % groups.length].id;

        const visited = new Set(
          handoffs
            .filter((h) => h.thread_id === prev.thread_id)
            .map((h) => h.group_id)
        );
        visited.add(currentGroupId);

        const candidate =
          groups.find((g) => !visited.has(g.id)) ??
          groups[(groups.findIndex((g) => g.id === currentGroupId) + 1 + idx) % groups.length];

        return {
          thread_id: prev.thread_id,
          week_number: nextWeek,
          group_id: currentGroupId,
          theme: `Definir tema da semana ${nextWeek}`,
          is_theme_hidden: false,
          passed_to_group_id: candidate.id !== currentGroupId ? candidate.id : null,
        };
      });

      const { error: insertErr } = await supabase
        .from('weekly_handoffs')
        .insert(newRows);

      if (insertErr) throw insertErr;

      setSelectedWeek(nextWeek);
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Erro ao gerar próxima semana.'));
    } finally {
      setBusyAction(false);
    }
  }

  async function handleAddManualThread(e: FormEvent) {
    e.preventDefault();
    if (!newThreadTitle.trim() || !newThreadGroupId || !newThreadTheme.trim()) return;

    setBusyAction(true);
    setError(null);
    try {
      const { data: created, error: tErr } = await supabase
        .from('game_threads')
        .insert({
          semester_id: semesterId,
          initial_title: newThreadTitle.trim(),
        })
        .select('*')
        .single();

      if (tErr) throw tErr;

      const otherGroup = groups.find((g) => g.id !== newThreadGroupId);

      const { error: hErr } = await supabase.from('weekly_handoffs').insert({
        thread_id: created.id,
        week_number: selectedWeek,
        group_id: newThreadGroupId,
        theme: newThreadTheme.trim(),
        is_theme_hidden: newThreadHidden,
        passed_to_group_id: otherGroup?.id ?? null,
      });

      if (hErr) throw hErr;

      setNewThreadTitle('');
      setNewThreadTheme('');
      setNewThreadHidden(false);
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Erro ao criar projeto.'));
    } finally {
      setBusyAction(false);
    }
  }

  async function handleSaveHandoff(handoffId: string) {
    const draft = edits[handoffId];
    if (!draft) return;

    setSavingId(handoffId);
    setError(null);
    try {
      const { error: updErr } = await supabase
        .from('weekly_handoffs')
        .update({
          theme: draft.theme.trim(),
          is_theme_hidden: draft.is_theme_hidden,
          passed_to_group_id: draft.passed_to_group_id || null,
        })
        .eq('id', handoffId);

      if (updErr) throw updErr;
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Erro ao salvar alterações.'));
    } finally {
      setSavingId(null);
    }
  }

  async function handleUploadThreadCover(threadId: string, e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Selecione um arquivo de imagem válido (PNG, JPG ou WebP).');
      return;
    }

    if (file.size > MAX_COVER_BYTES) {
      setError('A thumbnail deve ter no máximo 5 MB.');
      return;
    }

    setUploadingCoverThreadId(threadId);
    setError(null);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `covers/${semesterId}/${threadId}/${Date.now()}-${safeName}`;

      const { error: uploadErr } = await supabase.storage
        .from('media')
        .upload(path, file, { cacheControl: '3600', upsert: false });

      if (uploadErr) throw uploadErr;

      const { data: urlData } = supabase.storage.from('media').getPublicUrl(path);

      const { error: rpcErr } = await supabase.rpc('update_thread_cover', {
        p_thread_id: threadId,
        p_cover_url: urlData.publicUrl,
      });

      if (rpcErr) throw rpcErr;
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Erro ao atualizar thumbnail do projeto.'));
    } finally {
      setUploadingCoverThreadId(null);
    }
  }

  async function handleRemoveThreadCover(threadId: string) {
    setUploadingCoverThreadId(threadId);
    setError(null);
    try {
      const { error: rpcErr } = await supabase.rpc('update_thread_cover', {
        p_thread_id: threadId,
        p_cover_url: '',
      });
      if (rpcErr) throw rpcErr;
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Erro ao remover thumbnail.'));
    } finally {
      setUploadingCoverThreadId(null);
    }
  }

  async function handleDeleteHandoff(handoffId: string) {
    const ok = window.confirm('Remover esta entrada da semana?');
    if (!ok) return;

    const { error: delErr } = await supabase
      .from('weekly_handoffs')
      .delete()
      .eq('id', handoffId);

    if (delErr) {
      setError(delErr.message);
      return;
    }
    await loadData();
  }

  const weekHandoffs = handoffs.filter((h) => h.week_number === selectedWeek);
  const deliveredCount = weekHandoffs.filter((h) => Boolean(h.submitted_at)).length;

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-zinc-400">
        <Loader2 className="h-4 w-4 animate-spin" />
        Carregando projetos e rodadas...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Barra de ações rápidas e seletor de semana */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4">
        <div className="flex flex-wrap items-center gap-2">
          {weeks.map((week) => (
            <button
              key={week}
              type="button"
              onClick={() => setSelectedWeek(week)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                selectedWeek === week
                  ? 'bg-violet-600 text-white'
                  : 'border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Semana {week}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {threads.length === 0 ? (
            <button
              type="button"
              disabled={busyAction || groups.length < 2}
              onClick={() => void handleBootstrapWeekOne()}
              className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
            >
              {busyAction ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Iniciar Semana 1 (1 projeto por grupo)
            </button>
          ) : (
            <button
              type="button"
              disabled={busyAction || groups.length < 2}
              onClick={() => void handleGenerateNextWeek()}
              className="flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-violet-500 disabled:opacity-50"
            >
              {busyAction ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Shuffle className="h-4 w-4" />
              )}
              Gerar Semana {Math.max(...weeks) + 1} (Rotação)
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* Resumo de entregas da semana */}
      {weekHandoffs.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800/80 bg-zinc-950 px-4 py-3 text-xs">
          <span className="text-zinc-400">
            Acompanhamento da <strong className="text-zinc-100">Semana {selectedWeek}</strong>
          </span>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1 text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {deliveredCount} entregue(s)
            </span>
            <span className="flex items-center gap-1 text-amber-400">
              <Clock className="h-3.5 w-3.5" />
              {weekHandoffs.length - deliveredCount} pendente(s)
            </span>
          </div>
        </div>
      )}

      {/* Cards de entregas da semana */}
      {weekHandoffs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 p-8 text-center text-sm text-zinc-500">
          {groups.length < 2
            ? 'Crie pelo menos 2 grupos na aba "Grupos & Integrantes" para gerar as rodadas.'
            : 'Clique em "Iniciar Semana 1" acima ou adicione um projeto manualmente abaixo.'}
        </div>
      ) : (
        <div className="space-y-3">
          {weekHandoffs.map((handoff) => {
            const group = groupMap.get(handoff.group_id);
            const thread = threadMap.get(handoff.thread_id);
            const draft = edits[handoff.id] ?? {
              theme: handoff.theme ?? '',
              is_theme_hidden: Boolean(handoff.is_theme_hidden),
              passed_to_group_id: handoff.passed_to_group_id ?? '',
            };
            const isDirty =
              draft.theme !== (handoff.theme ?? '') ||
              draft.is_theme_hidden !== Boolean(handoff.is_theme_hidden) ||
              draft.passed_to_group_id !== (handoff.passed_to_group_id ?? '');

            return (
              <div
                key={handoff.id}
                className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    {/* Thumbnail do projeto */}
                    {thread && (
                      <div className="relative h-12 w-20 shrink-0 overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950">
                        {thread.cover_url ? (
                          <>
                            <img
                              src={thread.cover_url}
                              alt={`Capa de ${thread.initial_title}`}
                              className="h-full w-full object-cover"
                            />
                            <button
                              type="button"
                              disabled={uploadingCoverThreadId === thread.id}
                              onClick={() => void handleRemoveThreadCover(thread.id)}
                              className="absolute top-0.5 right-0.5 rounded bg-black/75 p-0.5 text-zinc-200 hover:bg-red-600"
                              title="Remover thumbnail"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </>
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-zinc-600">
                            <ImagePlus className="h-4 w-4" />
                          </div>
                        )}
                      </div>
                    )}

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: group?.accent_color ?? '#8b5cf6' }}
                        />
                        <span className="text-sm font-semibold text-zinc-100">
                          {group?.name ?? 'Grupo removido'}
                        </span>
                        <span className="text-xs text-zinc-500">•</span>
                        <span className="text-xs font-medium text-zinc-300">
                          {thread?.initial_title ?? 'Projeto'}
                        </span>
                      </div>

                      {thread && (
                        <label className="mt-1 inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-violet-400 hover:text-violet-300">
                          {uploadingCoverThreadId === thread.id ? (
                            <>
                              <Loader2 className="h-3 w-3 animate-spin" />
                              Enviando capa...
                            </>
                          ) : (
                            <>
                              <ImagePlus className="h-3 w-3" />
                              {thread.cover_url ? 'Trocar thumbnail' : 'Adicionar thumbnail'}
                            </>
                          )}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            onChange={(e) => void handleUploadThreadCover(thread.id, e)}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {handoff.submitted_at ? (
                      <span className="flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        Entregue em{' '}
                        {new Date(handoff.submitted_at).toLocaleDateString('pt-BR', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
                        <Clock className="h-3 w-3" />
                        Pendente
                      </span>
                    )}

                    {handoff.project_file_url && (
                      <a
                        href={handoff.project_file_url}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg border border-zinc-700 p-1.5 text-zinc-300 hover:border-violet-500 hover:text-violet-300"
                        title="Baixar arquivo entregue"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                    )}
                    {handoff.external_url && (
                      <a
                        href={handoff.external_url}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg border border-zinc-700 p-1.5 text-zinc-300 hover:border-violet-500 hover:text-violet-300"
                        title="Abrir link externo"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </div>

                {/* Edição de tema, visibilidade e próximo grupo */}
                <div className="grid gap-3 md:grid-cols-12">
                  <div className="md:col-span-5">
                    <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                      Tema da Semana
                    </label>
                    <input
                      type="text"
                      value={draft.theme}
                      onChange={(e) =>
                        setEdits((prev) => ({
                          ...prev,
                          [handoff.id]: { ...draft, theme: e.target.value },
                        }))
                      }
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-violet-500"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                      Visibilidade
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setEdits((prev) => ({
                          ...prev,
                          [handoff.id]: {
                            ...draft,
                            is_theme_hidden: !draft.is_theme_hidden,
                          },
                        }))
                      }
                      className={`flex w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        draft.is_theme_hidden
                          ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                          : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                      }`}
                      title="Quando oculto, apenas o Admin e os integrantes deste grupo veem o tema"
                    >
                      {draft.is_theme_hidden ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" />
                          Oculto
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5" />
                          Público
                        </>
                      )}
                    </button>
                  </div>

                  <div className="md:col-span-3">
                    <label className="mb-1 flex items-center gap-1 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                      <ArrowRight className="h-3 w-3" />
                      Passar para
                    </label>
                    <select
                      value={draft.passed_to_group_id}
                      onChange={(e) =>
                        setEdits((prev) => ({
                          ...prev,
                          [handoff.id]: { ...draft, passed_to_group_id: e.target.value },
                        }))
                      }
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-violet-500"
                    >
                      <option value="">— Não definido —</option>
                      {groups
                        .filter((g) => g.id !== handoff.group_id)
                        .map((target) => (
                          <option key={target.id} value={target.id}>
                            {target.name}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="flex items-end gap-2 md:col-span-2">
                    <button
                      type="button"
                      disabled={!isDirty || savingId === handoff.id}
                      onClick={() => void handleSaveHandoff(handoff.id)}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-violet-500 disabled:bg-zinc-800 disabled:text-zinc-500"
                    >
                      {savingId === handoff.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      Salvar
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleDeleteHandoff(handoff.id)}
                      className="rounded-xl border border-zinc-800 p-2 text-zinc-500 transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
                      title="Remover rodada"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Formulário manual para adicionar projeto avulso */}
      {groups.length > 0 && (
        <form
          onSubmit={handleAddManualThread}
          className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5"
        >
          <h3 className="text-sm font-semibold text-zinc-200">
            Adicionar projeto avulso na Semana {selectedWeek}
          </h3>
          <div className="grid gap-3 md:grid-cols-12">
            <input
              type="text"
              value={newThreadTitle}
              onChange={(e) => setNewThreadTitle(e.target.value)}
              placeholder="Nome inicial do projeto"
              required
              className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-violet-500 md:col-span-3"
            />
            <select
              value={newThreadGroupId}
              onChange={(e) => setNewThreadGroupId(e.target.value)}
              className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-violet-500 md:col-span-2"
            >
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newThreadTheme}
              onChange={(e) => setNewThreadTheme(e.target.value)}
              placeholder="Tema inicial"
              required
              className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-violet-500 md:col-span-3"
            />
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-300 md:col-span-2">
              <input
                type="checkbox"
                checked={newThreadHidden}
                onChange={(e) => setNewThreadHidden(e.target.checked)}
                className="h-3.5 w-3.5 accent-amber-500"
              />
              Tema oculto
            </label>
            <button
              type="submit"
              disabled={busyAction}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-zinc-800 px-3 py-2 text-xs font-semibold text-zinc-100 transition hover:bg-violet-600 disabled:opacity-50 md:col-span-2"
            >
              <Plus className="h-3.5 w-3.5" />
              Adicionar
            </button>
          </div>
        </form>
      )}
    </div>
  );
}