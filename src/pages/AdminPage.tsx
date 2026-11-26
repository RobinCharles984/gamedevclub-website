import { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  GitBranch,
  Layers,
  Loader2,
  Megaphone,
  RefreshCw,
  Shield,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import type { Semester } from '../types/database';
import { SemestersTab } from '../components/admin/SemestersTab';
import { GroupsMembersTab } from '../components/admin/GroupsMembersTab';
import { RoundsTab } from '../components/admin/RoundsTab';
import { AdminPostsTab } from '../components/admin/AdminPostsTab';

type AdminTab = 'semesters' | 'groups' | 'rounds' | 'posts';

export function AdminPage() {
  const { session, loading: authLoading } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('groups');
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [selectedSemesterId, setSelectedSemesterId] = useState<string>('');
  const [loadingSemesters, setLoadingSemesters] = useState(true);

  const loadSemesters = useCallback(async () => {
    setLoadingSemesters(true);
    const { data } = await supabase
      .from('semesters')
      .select('*')
      .order('created_at', { ascending: false });

    const list = (data ?? []) as Semester[];
    setSemesters(list);

    setSelectedSemesterId((prev) => {
      if (prev && list.some((s) => s.id === prev)) return prev;
      const active = list.find((s) => s.is_active) ?? list[0];
      return active?.id ?? '';
    });

    if (list.length === 0) {
      setActiveTab('semesters');
    }

    setLoadingSemesters(false);
  }, []);

  useEffect(() => {
    if (session.role === 'admin') {
      void loadSemesters();
    }
  }, [session.role, loadSemesters]);

  if (authLoading) {
    return (
      <div className="flex items-center gap-2 text-sm text-zinc-400">
        <Loader2 className="h-4 w-4 animate-spin" />
        Verificando permissões...
      </div>
    );
  }

  if (session.role !== 'admin') {
    return <Navigate to="/" replace />;
  }

  const selectedSemester = semesters.find((s) => s.id === selectedSemesterId);

  const tabs: { id: AdminTab; label: string; icon: typeof Layers; needsSemester: boolean }[] = [
    { id: 'semesters', label: 'Semestres', icon: Layers, needsSemester: false },
    { id: 'groups', label: 'Grupos & Integrantes', icon: Users, needsSemester: true },
    { id: 'rounds', label: 'Rodadas & Temas', icon: GitBranch, needsSemester: true },
    { id: 'posts', label: 'GameJams & Avisos', icon: Megaphone, needsSemester: true },
  ];

  return (
    <section className="space-y-6">
      {/* Cabeçalho + seletor de semestre em foco */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-600/20 text-violet-400 ring-1 ring-violet-500/40">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-zinc-100">
              Painel Administrativo
            </h1>
            <p className="text-xs text-zinc-400">
              Controle de semestres, códigos de acesso, temas semanais e GameJams.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {semesters.length > 0 && (
            <select
              value={selectedSemesterId}
              onChange={(e) => setSelectedSemesterId(e.target.value)}
              className="rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-sm font-medium text-zinc-100 outline-none focus:border-violet-500"
              aria-label="Selecionar semestre para gerenciar"
            >
              {semesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} • {s.engine} {s.is_active ? '(Ativo)' : ''}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => void loadSemesters()}
            className="rounded-xl border border-zinc-800 bg-zinc-900 p-2 text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-100"
            title="Recarregar dados"
          >
            <RefreshCw className={`h-4 w-4 ${loadingSemesters ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Navegação interna das abas */}
      <div className="flex flex-wrap gap-2">
        {tabs.map(({ id, label, icon: Icon, needsSemester }) => {
          const disabled = needsSemester && !selectedSemester;
          return (
            <button
              key={id}
              type="button"
              disabled={disabled}
              onClick={() => setActiveTab(id)}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
                activeTab === id
                  ? 'bg-violet-600 text-white shadow'
                  : 'border border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          );
        })}
      </div>

      {/* Conteúdo da aba selecionada */}
      <div>
        {activeTab === 'semesters' && (
          <SemestersTab semesters={semesters} onRefresh={loadSemesters} />
        )}

        {activeTab === 'groups' && selectedSemester && (
          <GroupsMembersTab
            semesterId={selectedSemester.id}
            semesterName={selectedSemester.name}
          />
        )}

        {activeTab === 'rounds' && selectedSemester && (
          <RoundsTab semesterId={selectedSemester.id} />
        )}

        {activeTab === 'posts' && selectedSemester && (
          <AdminPostsTab semesterId={selectedSemester.id} />
        )}
      </div>
    </section>
  );
}