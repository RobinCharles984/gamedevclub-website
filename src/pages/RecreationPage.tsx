import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Loader2, Lock, MessageSquare } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  getChannelKey,
  useNotifications,
  type ChatTarget,
} from '../contexts/NotificationContext';
import { DirectorySidebar } from '../components/recreation/DirectorySidebar';
import { ChatPanel } from '../components/recreation/ChatPanel';

interface RecreationLocationState {
  target?: ChatTarget;
  semesterId?: string | null;
}

export function RecreationPage() {
  const { session, loading: authLoading } = useAuth();
  const location = useLocation();
  const {
    semesters,
    groups,
    members,
    messages,
    chatReady,
    addLocalMessage,
    removeLocalMessage,
    getUnreadCountsForSemester,
    getChannelKeyForMessage,
    setActiveChatView,
    markChannelAsRead,
    markAllChannelsAsRead,
    isSenderMuted,
    toggleMuteSender,
  } = useNotifications();

  const [selectedSemesterId, setSelectedSemesterId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTarget, setSelectedTarget] = useState<ChatTarget>({ type: 'general' });
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  const isAdmin = session.role === 'admin';
  const isAllowed = session.role === 'member' || isAdmin;
  const currentMemberId = session.member?.member_id;
  const currentGroupId = session.member?.group_id;

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Seleciona semestre padrão ao carregar
  useEffect(() => {
    if (semesters.length === 0) return;

    setSelectedSemesterId((prev) => {
      if (prev && semesters.some((s) => s.id === prev)) return prev;
      if (
        session.member?.semester_id &&
        semesters.some((s) => s.id === session.member?.semester_id)
      ) {
        return session.member.semester_id;
      }
      const active = semesters.find((s) => s.is_active) ?? semesters[0];
      return active?.id ?? '';
    });
  }, [semesters, session.member?.semester_id]);

  // Abre automaticamente a conversa clicada no Toast visual
  useEffect(() => {
    const navState = location.state as RecreationLocationState | null;
    if (!navState?.target) return;

    if (navState.semesterId && semesters.some((s) => s.id === navState.semesterId)) {
      setSelectedSemesterId(navState.semesterId);
    }
    setSelectedTarget(navState.target);
    setMobileShowChat(true);
  }, [location.state, semesters]);

  const semesterGroups = useMemo(
    () => groups.filter((g) => g.semester_id === selectedSemesterId),
    [groups, selectedSemesterId]
  );

  const semesterGroupIds = useMemo(
    () => new Set(semesterGroups.map((g) => g.id)),
    [semesterGroups]
  );

  const semesterMembers = useMemo(
    () => members.filter((m) => semesterGroupIds.has(m.group_id)),
    [members, semesterGroupIds]
  );

  const groupMap = useMemo(
    () => new Map(groups.map((g) => [g.id, g])),
    [groups]
  );

  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  const selectedKey = getChannelKey(selectedTarget);

  const activeMessages = useMemo(
    () =>
      messages.filter(
        (m) => getChannelKeyForMessage(m, selectedSemesterId) === selectedKey
      ),
    [messages, getChannelKeyForMessage, selectedSemesterId, selectedKey]
  );

  const isViewingChat = isDesktop || mobileShowChat;

  // Informa ao NotificationContext qual canal está aberto agora (evita toast duplicado)
  useEffect(() => {
    if (!isAllowed || !selectedSemesterId || !isViewingChat) {
      setActiveChatView(null);
      return;
    }

    setActiveChatView({ channelKey: selectedKey, semesterId: selectedSemesterId });
    return () => setActiveChatView(null);
  }, [isAllowed, selectedSemesterId, selectedKey, isViewingChat, setActiveChatView]);

  // Marca canal atual como lido ao abrir ou receber novas mensagens nele
  useEffect(() => {
    if (!isAllowed || !chatReady || !selectedSemesterId || !isViewingChat) return;

    const latestIso = activeMessages[activeMessages.length - 1]?.created_at;
    markChannelAsRead(selectedKey, latestIso);
  }, [
    isAllowed,
    chatReady,
    selectedSemesterId,
    isViewingChat,
    selectedKey,
    activeMessages,
    markChannelAsRead,
  ]);

  const { unreadCounts, totalUnread } = useMemo(
    () =>
      getUnreadCountsForSemester(
        selectedSemesterId,
        isViewingChat ? selectedKey : null
      ),
    [getUnreadCountsForSemester, selectedSemesterId, isViewingChat, selectedKey]
  );

  if (authLoading) {
    return (
      <div className="flex items-center gap-2 py-12 text-sm text-zinc-400">
        <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
        Verificando acesso...
      </div>
    );
  }

  if (!isAllowed) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-zinc-800 bg-zinc-900/60 p-10 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-600/20 text-violet-400">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-lg font-bold text-zinc-100">
          Área exclusiva para integrantes
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          Clique em <strong className="text-zinc-200">Entrar</strong> no topo da página e informe o código do seu grupo para pesquisar equipes, trocar projetos e conversar no chat.
        </p>
      </div>
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-zinc-100">
            <MessageSquare className="h-6 w-6 text-violet-400" />
            Recreação & Trocas
            {totalUnread > 0 && (
              <span className="rounded-full bg-violet-600 px-2.5 py-0.5 text-xs font-bold text-white">
                {totalUnread} nova(s)
              </span>
            )}
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Pesquise grupos ou integrantes para trocar arquivos de projeto, assets e conversar em tempo real.
          </p>
        </div>
      </div>

      {!chatReady ? (
        <div className="flex items-center gap-2 py-12 text-sm text-zinc-400">
          <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
          Carregando diretório e conversas...
        </div>
      ) : (
        <div className="grid h-[70vh] min-h-[540px] overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 lg:grid-cols-12">
          {/* Sidebar: Diretório */}
          <div
            className={`h-full overflow-hidden lg:col-span-4 lg:block ${
              mobileShowChat ? 'hidden' : 'block'
            }`}
          >
            <DirectorySidebar
              semesters={semesters}
              selectedSemesterId={selectedSemesterId}
              onSelectSemester={(semId) => {
                setSelectedSemesterId(semId);
                setSelectedTarget({ type: 'general' });
              }}
              groups={semesterGroups}
              members={semesterMembers}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              selectedTarget={selectedTarget}
              onSelectTarget={(next) => {
                setSelectedTarget(next);
                setMobileShowChat(true);
              }}
              unreadCounts={unreadCounts}
              totalUnread={totalUnread}
              onMarkAllRead={() => markAllChannelsAsRead(selectedSemesterId)}
              isSenderMuted={isSenderMuted}
              onToggleMuteSender={toggleMuteSender}
              isAdmin={isAdmin}
              currentMemberId={currentMemberId}
              currentGroupId={currentGroupId}
            />
          </div>

          {/* Área de chat e arquivos */}
          <div
            className={`h-full overflow-hidden lg:col-span-8 lg:block ${
              mobileShowChat ? 'block' : 'hidden'
            }`}
          >
            <ChatPanel
              semesterId={selectedSemesterId}
              target={selectedTarget}
              messages={activeMessages}
              groupMap={groupMap}
              memberMap={memberMap}
              currentMemberId={currentMemberId}
              currentGroupId={currentGroupId}
              isAdmin={isAdmin}
              totalUnread={totalUnread}
              isSenderMuted={isSenderMuted}
              onToggleMuteSender={toggleMuteSender}
              onBackMobile={() => setMobileShowChat(false)}
              onMessageDeleted={removeLocalMessage}
              onMessageSent={addLocalMessage}
            />
          </div>
        </div>
      )}
    </section>
  );
}