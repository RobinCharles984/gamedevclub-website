import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Calendar, ExternalLink, Loader2, Megaphone, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type { Post, PostCategory } from '../../types/database';

interface AdminPostsTabProps {
  semesterId: string;
}

export function AdminPostsTab({ semesterId }: AdminPostsTabProps) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [category, setCategory] = useState<PostCategory>('gamejam');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [externalLink, setExternalLink] = useState('');
  const [eventDate, setEventDate] = useState('');

  const loadPosts = useCallback(async () => {
    setLoading(true);
    const { data, error: fetchErr } = await supabase
      .from('posts')
      .select('*')
      .eq('is_admin', true)
      .order('created_at', { ascending: false });

    if (fetchErr) {
      setError(fetchErr.message);
    } else {
      setPosts((data ?? []) as Post[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  async function handlePublish(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;

    setSubmitting(true);
    setError(null);
    try {
      const { error: insErr } = await supabase.from('posts').insert({
        semester_id: semesterId,
        author_member_id: null,
        is_admin: true,
        category,
        title: title.trim(),
        content: content.trim(),
        external_link: externalLink.trim() || null,
        event_date: eventDate ? new Date(eventDate).toISOString() : null,
      });

      if (insErr) throw insErr;

      setTitle('');
      setContent('');
      setExternalLink('');
      setEventDate('');
      await loadPosts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao publicar aviso.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(postId: string) {
    const ok = window.confirm('Remover esta publicação oficial?');
    if (!ok) return;

    const { error: delErr } = await supabase.from('posts').delete().eq('id', postId);
    if (delErr) {
      setError(delErr.message);
      return;
    }
    await loadPosts();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <form
        onSubmit={handlePublish}
        className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 lg:col-span-5"
      >
        <div>
          <h2 className="text-base font-semibold text-zinc-100">
            Nova Publicação Oficial
          </h2>
          <p className="text-xs text-zinc-400">
            Aparece imediatamente na aba de Publicações com selo oficial do clube.
          </p>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-400">
            Categoria
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as PostCategory)}
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 outline-none focus:border-violet-500"
          >
            <option value="gamejam">GameJam</option>
            <option value="news">Aviso / Notícia</option>
            <option value="release">Destaque de Jogo</option>
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-400">
            Título
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex: GameJam Final CDG 2026.2"
            required
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 outline-none focus:border-violet-500"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-400">
            Descrição / Regras / Tema
          </label>
          <textarea
            rows={4}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Detalhes da GameJam, tema (ou tema livre), regras de entrega..."
            required
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 outline-none focus:border-violet-500"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-400">
              Data do Evento (opcional)
            </label>
            <input
              type="datetime-local"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-violet-500"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-400">
              Link (itch.io, inscrição...)
            </label>
            <input
              type="url"
              value={externalLink}
              onChange={(e) => setExternalLink(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-violet-500"
            />
          </div>
        </div>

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
          Publicar Agora
        </button>
      </form>

      <div className="space-y-3 lg:col-span-7">
        <h2 className="text-base font-semibold text-zinc-100">
          Publicações Oficiais ({posts.length})
        </h2>

        {loading ? (
          <div className="flex items-center gap-2 text-sm text-zinc-400">
            <Loader2 className="h-4 w-4 animate-spin" />
            Carregando publicações...
          </div>
        ) : posts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 p-8 text-center text-sm text-zinc-500">
            Nenhuma publicação oficial cadastrada ainda.
          </div>
        ) : (
          <div className="space-y-3">
            {posts.map((post) => (
              <div
                key={post.id}
                className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4"
              >
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-violet-300">
                      <Megaphone className="h-3 w-3" />
                      {post.category}
                    </span>
                    <h3 className="mt-1.5 font-semibold text-zinc-100">{post.title}</h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleDelete(post.id)}
                    className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-red-500/10 hover:text-red-300"
                    title="Excluir publicação"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <p className="whitespace-pre-line text-xs leading-relaxed text-zinc-400">
                  {post.content}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-zinc-500">
                  {post.event_date && (
                    <span className="flex items-center gap-1 text-zinc-300">
                      <Calendar className="h-3.5 w-3.5 text-violet-400" />
                      {new Date(post.event_date).toLocaleString('pt-BR', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </span>
                  )}
                  {post.external_link && (
                    <a
                      href={post.external_link}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1 text-violet-400 hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Acessar link
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}