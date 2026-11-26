import { useState, type FormEvent } from 'react';
import { CheckCircle2, Cpu, Loader2, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type { Semester } from '../../types/database';

interface SemestersTabProps {
  semesters: Semester[];
  onRefresh: () => Promise<void>;
}

const ENGINE_PRESETS = ['GameMaker', 'Unity', 'Godot', 'Unreal Engine', 'Web / JS'];

export function SemestersTab({ semesters, onRefresh }: SemestersTabProps) {
  const [name, setName] = useState('');
  const [engine, setEngine] = useState('GameMaker');
  const [setActive, setSetActive] = useState(semesters.length === 0);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || !engine.trim()) return;

    setError(null);
    setSubmitting(true);
    try {
      if (setActive) {
        await supabase.from('semesters').update({ is_active: false }).eq('is_active', true);
      }

      const { error: insertError } = await supabase.from('semesters').insert({
        name: name.trim(),
        engine: engine.trim(),
        is_active: setActive,
      });

      if (insertError) throw insertError;

      setName('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar semestre.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleActivate(semesterId: string) {
    setBusyId(semesterId);
    setError(null);
    try {
      await supabase.from('semesters').update({ is_active: false }).neq('id', semesterId);
      const { error: updateError } = await supabase
        .from('semesters')
        .update({ is_active: true })
        .eq('id', semesterId);

      if (updateError) throw updateError;
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao ativar semestre.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(semester: Semester) {
    const confirmed = window.confirm(
      `Excluir o semestre "${semester.name}"? Todos os grupos, integrantes e entregas dele serão removidos.`
    );
    if (!confirmed) return;

    setBusyId(semester.id);
    setError(null);
    try {
      const { error: deleteError } = await supabase
        .from('semesters')
        .delete()
        .eq('id', semester.id);

      if (deleteError) throw deleteError;
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir semestre.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Formulário de novo semestre */}
      <form
        onSubmit={handleCreate}
        className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 lg:col-span-5"
      >
        <div>
          <h2 className="text-base font-semibold text-zinc-100">Novo Semestre</h2>
          <p className="text-xs text-zinc-400">
            Cada semestre aparece como uma aba na página Geral com a engine adotada.
          </p>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-400">
            Identificação do Semestre
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex: 2027.1"
            required
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 outline-none focus:border-violet-500"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-400">
            Engine Utilizada
          </label>
          <input
            type="text"
            value={engine}
            onChange={(e) => setEngine(e.target.value)}
            placeholder="Ex: GameMaker, Unity..."
            required
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 outline-none focus:border-violet-500"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {ENGINE_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setEngine(preset)}
                className={`rounded-lg px-2.5 py-1 text-xs transition ${
                  engine === preset
                    ? 'bg-violet-600/30 text-violet-200 ring-1 ring-violet-500/50'
                    : 'bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-2.5 text-xs text-zinc-300">
          <input
            type="checkbox"
            checked={setActive}
            onChange={(e) => setSetActive(e.target.checked)}
            className="h-4 w-4 rounded border-zinc-700 bg-zinc-950 accent-violet-600"
          />
          Definir como semestre ativo imediatamente
        </label>

        {error && (
          <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:opacity-60"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Plus className="h-4 w-4" />
          )}
          Criar Semestre
        </button>
      </form>

      {/* Lista de semestres */}
      <div className="space-y-3 lg:col-span-7">
        <h2 className="text-base font-semibold text-zinc-100">
          Semestres Cadastrados ({semesters.length})
        </h2>

        {semesters.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 p-8 text-center text-sm text-zinc-500">
            Nenhum semestre cadastrado ainda. Crie o primeiro ao lado.
          </div>
        ) : (
          <div className="space-y-2.5">
            {semesters.map((semester) => (
              <div
                key={semester.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-950 text-violet-400 ring-1 ring-zinc-800">
                    <Cpu className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-zinc-100">{semester.name}</span>
                      {semester.is_active && (
                        <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                          Ativo
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-400">Engine: {semester.engine}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {!semester.is_active && (
                    <button
                      type="button"
                      disabled={busyId === semester.id}
                      onClick={() => void handleActivate(semester.id)}
                      className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-violet-500 hover:text-violet-300 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Ativar
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyId === semester.id}
                    onClick={() => void handleDelete(semester)}
                    className="rounded-lg border border-zinc-800 p-2 text-zinc-400 transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50"
                    title="Excluir semestre"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}