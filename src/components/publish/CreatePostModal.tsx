import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Calendar,
  Gamepad2,
  GitBranch,
  ImagePlus,
  Link2,
  Loader2,
  Newspaper,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';
import type { GameThread, PostCategory, Semester } from '../../types/database';

interface CreatePostModalProps {
  isOpen: boolean;
  semesters: Semester[];
  threads: GameThread[];
  defaultSemesterId: string;
  onClose: () => void;
  onCreated: () => Promise<void>;
}

const MAX_COVER_BYTES = 5 * 1024 * 1024; // 5 MB

function getErrorMessage(err: unknown, fallback: string): string {
  if (typeof err === 'object' && err !== null && 'message' in err) {
    return String((err as { message: unknown }).message);
  }
  return fallback;
}

export function CreatePostModal({
  isOpen,
  semesters,
  threads,
  defaultSemesterId,
  onClose,
  onCreated,
}: CreatePostModalProps) {
  const { session } = useAuth();

  const [category, setCategory] = useState<PostCategory>('release');
  const [semesterId, setSemesterId] = useState<string>(defaultSemesterId);
  const [threadId, setThreadId] = useState<string>('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [externalLink, setExternalLink] = useState('');
  const [eventDate, setEventDate] = useState('');

  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (defaultSemesterId && !semesterId) {
      setSemesterId(defaultSemesterId);
    }
  }, [defaultSemesterId, semesterId]);

  useEffect(() => {
    if (!coverFile) {
      setCoverPreview(null);
      return;
    }
    const url = URL.createObjectURL(coverFile);
    setCoverPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [coverFile]);

  const semesterThreads = useMemo(
    () => threads.filter((t) => !semesterId || t.semester_id === semesterId),
    [threads, semesterId]
  );

  const selectedThread = useMemo(
    () => threads.find((t) => t.id === threadId),
    [threads, threadId]
  );

  if (!isOpen) return null;

  function handleCoverChange(e: ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = e.target.files?.[0] ?? null;
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Escolha uma imagem válida (PNG, JPG, WebP ou GIF).');
      return;
    }

    if (file.size > MAX_COVER_BYTES) {
      setError('A imagem de capa deve ter no máximo 5 MB.');
      return;
    }

    setCoverFile(file);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;

    if (session.role === 'visitor') {
      setError('Entre como integrante ou Admin para publicar.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      let finalCoverUrl: string | null =
        category === 'release' ? (selectedThread?.cover_url ?? null) : null;

      if (coverFile) {
        const safeName = coverFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const storagePath = `posts/${semesterId || 'geral'}/${Date.now()}-${safeName}`;

        const { error: uploadErr } = await supabase.storage
          .from('media')
          .upload(storagePath, coverFile, { cacheControl: '3600', upsert: false });

        if (uploadErr) throw uploadErr;

        const { data: urlData } = supabase.storage
          .from('media')
          .getPublicUrl(storagePath);

        finalCoverUrl = urlData.publicUrl;
      }

      const isAdmin = session.role === 'admin';
      const authorMemberId =
        session.role === 'member' ? (session.member?.member_id ?? null) : null;

      const { error: insertErr } = await supabase.from('posts').insert({
        semester_id: semesterId || null,
        thread_id: category === 'release' && threadId ? threadId : null,
        author_member_id: authorMemberId,
        is_admin: isAdmin,
        category,
        title: title.trim(),
        content: content.trim(),
        cover_url: finalCoverUrl,
        external_link: externalLink.trim() || null,
        event_date:
          category === 'gamejam' && eventDate
            ? new Date(eventDate).toISOString()
            : null,
      });

      if (insertErr) throw insertErr;

      await onCreated();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'Erro ao criar publicação.'));
    } finally {
      setSubmitting(false);
    }
  }

  const categoryOptions: {
    id: PostCategory;
    label: string;
    icon: typeof Gamepad2;
  }[] = [
    { id: 'release', label: 'Jogo', icon: Gamepad2 },
    { id: 'gamejam', label: 'GameJam', icon: Trophy },
    { id: 'news', label: 'Notícia', icon: Newspaper },
  ];

  const effectivePreview =
    coverPreview ?? (category === 'release' ? (selectedThread?.cover_url ?? null) : null);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-zinc-100">Nova Publicação</h2>
            <p className="text-xs text-zinc-400">
              Compartilhe um jogo finalizado, versão passada ou divulgação de GameJam.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
            aria-label="Fechar modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Categoria */}
          <div className="grid grid-cols-3 gap-2 rounded-xl bg-zinc-950 p-1">
            {categoryOptions.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setCategory(id)}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                  category === id
                    ? 'bg-violet-600 text-white shadow'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>

          {/* Semestre e Projeto vinculado */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-400">
                Semestre
              </label>
              <select
                value={semesterId}
                onChange={(e) => {
                  setSemesterId(e.target.value);
                  setThreadId('');
                }}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-xs text-zinc-100 outline-none focus:border-violet-500"
              >
                <option value="">Geral / Sem semestre</option>
                {semesters.map((sem) => (
                  <option key={sem.id} value={sem.id}>
                    {sem.name} • {sem.engine}
                  </option>
                ))}
              </select>
            </div>

            {category === 'release' ? (
              <div>
                <label className="mb-1.5 flex items-center gap-1 text-xs font-medium uppercase tracking-wider text-zinc-400">
                  <GitBranch className="h-3.5 w-3.5" />
                  Vincular a um Projeto
                </label>
                <select
                  value={threadId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setThreadId(nextId);
                    const found = threads.find((t) => t.id === nextId);
                    if (found && !title.trim()) {
                      setTitle(found.initial_title);
                    }
                  }}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-xs text-zinc-100 outline-none focus:border-violet-500"
                >
                  <option value="">Jogo avulso / GameJam</option>
                  {semesterThreads.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.initial_title}
                    </option>
                  ))}
                </select>
              </div>
            ) : category === 'gamejam' ? (
              <div>
                <label className="mb-1.5 flex items-center gap-1 text-xs font-medium uppercase tracking-wider text-zinc-400">
                  <Calendar className="h-3.5 w-3.5" />
                  Data do Evento
                </label>
                <input
                  type="datetime-local"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-violet-500"
                />
              </div>
            ) : (
              <div />
            )}
          </div>

          {category === 'release' && threadId && (
            <p className="rounded-xl border border-violet-500/25 bg-violet-500/10 px-3 py-2 text-[11px] text-violet-200">
              Ao vincular um projeto, todos os grupos que trabalharam nele nas rodadas semanais aparecem automaticamente nos créditos (e a capa é herdada caso não envie uma nova).
            </p>
          )}

          {/* Título */}
          <div>
            <label
              htmlFor="post-title"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-400"
            >
              Título
            </label>
            <input
              id="post-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                category === 'gamejam'
                  ? 'Ex: Global Game Jam / GameJam Final CDG'
                  : category === 'release'
                    ? 'Ex: Nome do Jogo (Versão Final)'
                    : 'Ex: Dica de shader no GameMaker'
              }
              required
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-violet-500"
            />
          </div>

          {/* Descrição */}
          <div>
            <label
              htmlFor="post-content"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-400"
            >
              Descrição
            </label>
            <textarea
              id="post-content"
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={
                category === 'gamejam'
                  ? 'Tema, regras, premiação, como montar equipe...'
                  : 'Conte sobre o jogo, controles, mudanças da semana ou novidades...'
              }
              required
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-violet-500"
            />
          </div>

          {/* Link externo */}
          <div>
            <label
              htmlFor="post-link"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-zinc-400"
            >
              <Link2 className="h-3.5 w-3.5" />
              Link (itch.io, GitHub, página da GameJam — opcional)
            </label>
            <input
              id="post-link"
              type="url"
              value={externalLink}
              onChange={(e) => setExternalLink(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-violet-500"
            />
          </div>

          {/* Capa / Banner */}
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-400">
              Imagem de Capa / Print (opcional — até 5 MB)
            </label>

            {effectivePreview ? (
              <div className="relative overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
                <img
                  src={effectivePreview}
                  alt="Preview da capa"
                  className="h-40 w-full object-cover"
                />
                <div className="absolute top-2 right-2 flex items-center gap-1.5">
                  <label className="cursor-pointer rounded-lg bg-zinc-950/85 px-2.5 py-1.5 text-[11px] font-medium text-zinc-100 ring-1 ring-zinc-700 hover:bg-zinc-900">
                    Trocar
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={handleCoverChange}
                      className="hidden"
                    />
                  </label>
                  {coverFile && (
                    <button
                      type="button"
                      onClick={() => setCoverFile(null)}
                      className="rounded-lg bg-red-600/90 p-1.5 text-white hover:bg-red-500"
                      title="Remover imagem"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 bg-zinc-950/70 px-4 py-4 text-xs text-zinc-400 transition hover:border-violet-500/60 hover:text-zinc-200">
                <ImagePlus className="h-4 w-4 text-violet-400" />
                <span>Clique para enviar uma capa ou print</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleCoverChange}
                  className="hidden"
                />
              </label>
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-800 px-4 py-2 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-violet-500 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Publicar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}