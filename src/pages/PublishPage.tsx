import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import {
  Calendar,
  Gamepad2,
  Loader2,
  Megaphone,
  Newspaper,
  Plus,
  Search,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import type {
  GameThread,
  Group,
  Member,
  Post,
  PostCategory,
  Semester,
  WeeklyHandoff,
} from '../types/database';
import { CreatePostModal } from '../components/publish/CreatePostModal';
import { PostCard } from '../components/publish/PostCard';

type CategoryFilter = 'all' | PostCategory;

export function PublishPage() {
  const { session } = useAuth();

  const [posts, setPosts] = useState<Post[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [threads, setThreads] = useState<GameThread[]>([]);
  const [handoffs, setHandoffs] = useState<WeeklyHandoff[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filtros
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [semesterFilter, setSemesterFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal de nova publicação
  const [modalOpen, setModalOpen] = useState(false);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    setError(null);
    try {
      const [
        postsRes,
        semestersRes,
        groupsRes,
        membersRes,
        threadsRes,
        handoffsRes,
      ] = await Promise.all([
        supabase.from('posts').select('*').order('created_at', { ascending: false }),
        supabase.from('semesters').select('*').order('created_at', { ascending: false }),
        supabase.from('groups').select('*'),
        supabase.from('members').select('*'),
        supabase.from('game_threads').select('*').order('created_at', { ascending: true }),
        supabase
          .from('weekly_handoffs_safe')
          .select('*')
          .order('week_number', { ascending: true }),
      ]);

      if (postsRes.error) throw postsRes.error;
      if (semestersRes.error) throw semestersRes.error;
      if (groupsRes.error) throw groupsRes.error;
      if (membersRes.error) throw membersRes.error;
      if (threadsRes.error) throw threadsRes.error;
      if (handoffsRes.error) throw handoffsRes.error;

      setPosts((postsRes.data ?? []) as Post[]);
      setSemesters((semestersRes.data ?? []) as Semester[]);
      setGroups((groupsRes.data ?? []) as Group[]);
      setMembers((membersRes.data ?? []) as Member[]);
      setThreads((threadsRes.data ?? []) as GameThread[]);
      setHandoffs((handoffsRes.data ?? []) as WeeklyHandoff[]);
    } catch (err) {
      const msg =
        typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Erro ao carregar publicações.';
      setError(msg);
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const knownIdsRef = useRef({
    semesters: new Set<string>(),
    members: new Set<string>(),
    threads: new Set<string>(),
  });

  useEffect(() => {
    knownIdsRef.current = {
      semesters: new Set(semesters.map((s) => s.id)),
      members: new Set(members.map((m) => m.id)),
      threads: new Set(threads.map((t) => t.id)),
    };
  }, [semesters, members, threads]);

  // Atualização em tempo real do mural (INSERT, UPDATE e DELETE)
  useEffect(() => {
    const channel = supabase
      .channel('publish-page-posts-realtime')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'posts' },
        (payload) => {
          const incoming = payload.new as Post;

          setPosts((prev) => {
            if (prev.some((p) => p.id === incoming.id)) return prev;
            return [incoming, ...prev];
          });

          const known = knownIdsRef.current;
          const missingMeta =
            (incoming.semester_id && !known.semesters.has(incoming.semester_id)) ||
            (incoming.author_member_id && !known.members.has(incoming.author_member_id)) ||
            (incoming.thread_id && !known.threads.has(incoming.thread_id));

          if (missingMeta) {
            void loadData(true);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'posts' },
        (payload) => {
          const updated = payload.new as Post;
          setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'posts' },
        (payload) => {
          const deletedId = (payload.old as { id?: string }).id;
          if (!deletedId) return;
          setPosts((prev) => prev.filter((p) => p.id !== deletedId));
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [loadData]);

  const semesterMap = useMemo(
    () => new Map(semesters.map((s) => [s.id, s])),
    [semesters]
  );
  const groupMap = useMemo(
    () => new Map(groups.map((g) => [g.id, g])),
    [groups]
  );
  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  // Agrupa handoffs por thread para montar créditos automáticos e último arquivo liberado
  const threadMetaMap = useMemo(() => {
    const map = new Map<
      string,
      { creditedGroups: Group[]; latestOpenableHandoff?: WeeklyHandoff }
    >();

    const byThread = new Map<string, WeeklyHandoff[]>();
    for (const h of handoffs) {
      const list = byThread.get(h.thread_id) ?? [];
      list.push(h);
      byThread.set(h.thread_id, list);
    }

    for (const [threadId, list] of byThread.entries()) {
      const sorted = [...list].sort((a, b) => a.week_number - b.week_number);
      const seenGroupIds = new Set<string>();
      const credited: Group[] = [];

      for (const h of sorted) {
        if (!seenGroupIds.has(h.group_id)) {
          seenGroupIds.add(h.group_id);
          const g = groupMap.get(h.group_id);
          if (g) credited.push(g);
        }
      }

      const openable = [...sorted]
        .reverse()
        .find((h) => h.project_file_url && h.allow_open_project);

      map.set(threadId, {
        creditedGroups: credited,
        latestOpenableHandoff: openable,
      });
    }

    return map;
  }, [handoffs, groupMap]);

  // Próximas GameJams em destaque
  const upcomingJams = useMemo(() => {
    const now = Date.now();
    return posts
      .filter(
        (p) =>
          p.category === 'gamejam' &&
          p.event_date &&
          new Date(p.event_date).getTime() >= now
      )
      .sort(
        (a, b) =>
          new Date(a.event_date!).getTime() - new Date(b.event_date!).getTime()
      );
  }, [posts]);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return posts.filter((post) => {
      if (categoryFilter !== 'all' && post.category !== categoryFilter) {
        return false;
      }
      if (semesterFilter !== 'all' && post.semester_id !== semesterFilter) {
        return false;
      }
      if (!q) return true;

      const authorName = post.author_member_id
        ? (memberMap.get(post.author_member_id)?.name.toLowerCase() ?? '')
        : '';

      return (
        post.title.toLowerCase().includes(q) ||
        post.content.toLowerCase().includes(q) ||
        authorName.includes(q)
      );
    });
  }, [posts, categoryFilter, semesterFilter, searchQuery, memberMap]);

  async function handleDeletePost(post: Post) {
    const confirmed = window.confirm(`Excluir a publicação "${post.title}"?`);
    if (!confirmed) return;

    const { error: delErr } = await supabase.from('posts').delete().eq('id', post.id);
    if (delErr) {
      setError(delErr.message);
      return;
    }
    setPosts((prev) => prev.filter((p) => p.id !== post.id));
  }

  const canPublish = session.role === 'admin' || session.role === 'member';
  const defaultSemesterId =
    session.member?.semester_id ??
    semesters.find((s) => s.is_active)?.id ??
    semesters[0]?.id ??
    '';

  const filterButtons: {
    id: CategoryFilter;
    label: string;
    icon: typeof Megaphone;
  }[] = [
    { id: 'all', label: 'Todas', icon: Megaphone },
    { id: 'release', label: 'Jogos', icon: Gamepad2 },
    { id: 'gamejam', label: 'GameJams', icon: Trophy },
    { id: 'news', label: 'Notícias', icon: Newspaper },
  ];

  return (
    <section className="space-y-7">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-800 pb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
            Publicações & GameJams
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Vitrine de jogos finalizados ou passados pelo clube, calendário de GameJams e novidades.
          </p>
        </div>

        {canPublish && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500"
          >
            <Plus className="h-4 w-4" />
            Nova Publicação
          </button>
        )}
      </div>

      {/* Próxima GameJam em destaque */}
      {upcomingJams.length > 0 &&
        (categoryFilter === 'all' || categoryFilter === 'gamejam') && (
          <div className="rounded-2xl border border-amber-500/35 bg-gradient-to-r from-amber-950/35 via-zinc-900 to-zinc-900 p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                  <Sparkles className="h-4 w-4" />
                  Próxima GameJam no Radar
                </span>
                <h2 className="text-lg font-bold text-zinc-100">
                  {upcomingJams[0].title}
                </h2>
                <p className="flex items-center gap-1.5 text-xs text-zinc-300">
                  <Calendar className="h-3.5 w-3.5 text-amber-400" />
                  {new Date(upcomingJams[0].event_date!).toLocaleString('pt-BR', {
                    dateStyle: 'full',
                    timeStyle: 'short',
                  })}
                </p>
              </div>

              {upcomingJams[0].external_link && (
                <a
                  href={upcomingJams[0].external_link}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-zinc-950 transition hover:bg-amber-400"
                >
                  Ver Detalhes / Inscrição
                </a>
              )}
            </div>
          </div>
        )}

      {/* Barra de filtros */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {filterButtons.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setCategoryFilter(id)}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                categoryFilter === id
                  ? 'bg-violet-600 text-white'
                  : 'border border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {semesters.length > 0 && (
            <select
              value={semesterFilter}
              onChange={(e) => setSemesterFilter(e.target.value)}
              className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-200 outline-none focus:border-violet-500"
              aria-label="Filtrar por semestre"
            >
              <option value="all">Todos os semestres</option>
              {semesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} • {s.engine}
                </option>
              ))}
            </select>
          )}

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar jogo, jam ou autor..."
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2 pr-3 pl-9 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-violet-500"
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* Feed de publicações */}
      {loading ? (
        <div className="flex items-center gap-2 py-12 text-sm text-zinc-400">
          <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
          Carregando publicações...
        </div>
      ) : filteredPosts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-12 text-center">
          <Megaphone className="mx-auto h-9 w-9 text-zinc-600" />
          <h2 className="mt-3 text-base font-semibold text-zinc-200">
            Nenhuma publicação encontrada
          </h2>
          <p className="mt-1 text-xs text-zinc-500">
            {posts.length === 0
              ? 'Ainda não há jogos ou GameJams divulgados. Use o botão "Nova Publicação" para inaugurar o mural.'
              : 'Tente limpar os filtros de busca ou categoria.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredPosts.map((post) => {
            const authorMember = post.author_member_id
              ? memberMap.get(post.author_member_id)
              : undefined;
            const authorGroup = authorMember
              ? groupMap.get(authorMember.group_id)
              : undefined;
            const threadMeta = post.thread_id
              ? threadMetaMap.get(post.thread_id)
              : undefined;

            const canDelete =
              session.role === 'admin' ||
              (session.role === 'member' &&
                Boolean(
                  post.author_member_id &&
                    post.author_member_id === session.member?.member_id
                ));

            return (
              <PostCard
                key={post.id}
                post={post}
                semester={post.semester_id ? semesterMap.get(post.semester_id) : undefined}
                authorMember={authorMember}
                authorGroup={authorGroup}
                creditedGroups={threadMeta?.creditedGroups ?? []}
                latestOpenableHandoff={threadMeta?.latestOpenableHandoff}
                canDelete={canDelete}
                onDelete={(target) => void handleDeletePost(target)}
              />
            );
          })}
        </div>
      )}

      {/* Modal de nova publicação */}
      <CreatePostModal
        key={modalOpen ? 'open' : 'closed'}
        isOpen={modalOpen}
        semesters={semesters}
        threads={threads}
        defaultSemesterId={defaultSemesterId}
        onClose={() => setModalOpen(false)}
        onCreated={() => loadData(true)}
      />
    </section>
  );
}