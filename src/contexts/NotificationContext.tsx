import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import {
  playMessageChime,
  playPostChime,
  unlockNotificationAudio,
} from '../lib/sound';
import { useAuth } from './AuthContext';
import type {
  Group,
  Member,
  Message,
  Post,
  PostCategory,
  Semester,
} from '../types/database';

export type ChatTarget =
  | { type: 'general' }
  | { type: 'admin' }
  | { type: 'group'; groupId: string }
  | { type: 'member'; memberId: string };

export interface MessageToast {
  kind: 'message';
  id: string;
  senderName: string;
  senderKey: string;
  senderIsAdmin: boolean;
  accentColor: string;
  channelLabel: string;
  preview: string;
  target: ChatTarget;
  semesterId: string | null;
}

export interface PostToast {
  kind: 'post';
  id: string;
  category: PostCategory;
  title: string;
  preview: string;
  authorName: string;
  senderKey: string | null;
  isAdminAuthor: boolean;
}

export type AppToast = MessageToast | PostToast;

interface NotificationContextValue {
  // Dados compartilhados da Recreação
  semesters: Semester[];
  groups: Group[];
  members: Member[];
  messages: Message[];
  chatReady: boolean;
  refreshChatData: () => Promise<void>;
  addLocalMessage: (msg: Message) => void;
  removeLocalMessage: (id: string) => void;

  // Badges da Navbar e canais
  unreadPostsCount: number;
  totalUnreadChat: number;
  getUnreadCountsForSemester: (
    semesterId: string,
    activeKey?: string | null
  ) => { unreadCounts: Record<string, number>; totalUnread: number };
  getChannelKeyForMessage: (
    msg: Message,
    semesterIdFilter?: string
  ) => string | null;

  // Controle de leitura
  setActiveChatView: (
    view: { channelKey: string; semesterId: string } | null
  ) => void;
  markChannelAsRead: (channelKey: string, latestIso?: string) => void;
  markAllChannelsAsRead: (semesterId?: string) => void;
  markPostsAsRead: () => void;

  // Silenciamento (global e por remetente)
  alertsMuted: boolean;
  toggleAlertsMuted: () => void;
  mutedSenderKeys: string[];
  isSenderMuted: (senderKey: string) => boolean;
  toggleMuteSender: (senderKey: string) => void;

  // Toasts visuais
  toasts: AppToast[];
  dismissToast: (toastId: string) => void;
}

const NotificationContext = createContext<NotificationContextValue | undefined>(
  undefined
);

export function getChannelKey(target: ChatTarget): string {
  if (target.type === 'general') return 'general';
  if (target.type === 'admin') return 'admin';
  if (target.type === 'group') return `group:${target.groupId}`;
  return `member:${target.memberId}`;
}

export function getSenderKeyFromMessage(msg: Message): string {
  if (msg.is_admin) return 'admin';
  return `member:${msg.sender_member_id ?? 'unknown'}`;
}

export function getMemberSenderKey(memberId: string): string {
  return `member:${memberId}`;
}

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonStorage(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignora caso localStorage esteja indisponível
  }
}

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const location = useLocation();

  const isAdmin = session.role === 'admin';
  const isMember = session.role === 'member' && Boolean(session.member);
  const canUseChat = isAdmin || isMember;
  const currentMemberId = session.member?.member_id;
  const currentGroupId = session.member?.group_id;

  const actorKey = useMemo(() => {
    if (isAdmin) return `admin_${session.user_id ?? 'default'}`;
    if (isMember && currentMemberId) return `member_${currentMemberId}`;
    return 'visitor';
  }, [isAdmin, isMember, session.user_id, currentMemberId]);

  const chatReadKey = `gdc_chat_read_v2_${actorKey}`;
  const postsReadKey = `gdc_posts_read_v1_${actorKey}`;
  const alertsMuteKey = `gdc_alerts_muted_${actorKey}`;
  const mutedSendersKey = `gdc_muted_senders_${actorKey}`;

  // Estado do chat e diretório
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [chatReady, setChatReady] = useState(false);

  // Estado de publicações para badge
  const [postsMeta, setPostsMeta] = useState<
    Pick<Post, 'id' | 'created_at' | 'is_admin' | 'author_member_id'>[]
  >([]);

  // Controle de leitura e preferências
  const [lastReadMap, setLastReadMap] = useState<Record<string, number>>({});
  const [lastPostsReadAt, setLastPostsReadAt] = useState<number>(() => Date.now());
  const [alertsMuted, setAlertsMuted] = useState(false);
  const [mutedSenderKeys, setMutedSenderKeys] = useState<string[]>([]);

  // Canal ativo na tela de Recreação + Toasts
  const [activeChatView, setActiveChatView] = useState<{
    channelKey: string;
    semesterId: string;
  } | null>(null);
  const [toasts, setToasts] = useState<AppToast[]>([]);

  // Refs para callbacks de Realtime sempre lerem o estado mais recente
  const activeChatViewRef = useRef(activeChatView);
  const locationPathRef = useRef(location.pathname);
  const alertsMutedRef = useRef(alertsMuted);
  const mutedSenderKeysRef = useRef(mutedSenderKeys);
  const groupsRef = useRef(groups);
  const membersRef = useRef(members);
  const messagesRef = useRef(messages);
  const postsMetaRef = useRef(postsMeta);

  useEffect(() => {
    activeChatViewRef.current = activeChatView;
  }, [activeChatView]);

  useEffect(() => {
    locationPathRef.current = location.pathname;
  }, [location.pathname]);

  useEffect(() => {
    alertsMutedRef.current = alertsMuted;
  }, [alertsMuted]);

  useEffect(() => {
    mutedSenderKeysRef.current = mutedSenderKeys;
  }, [mutedSenderKeys]);

  useEffect(() => {
    groupsRef.current = groups;
  }, [groups]);

  useEffect(() => {
    membersRef.current = members;
  }, [members]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    postsMetaRef.current = postsMeta;
  }, [postsMeta]);

  // Libera Web Audio API no primeiro clique/tecla do usuário
  useEffect(() => {
    const unlock = () => unlockNotificationAudio();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Carrega preferências salvas ao trocar de usuário
  useEffect(() => {
    setLastReadMap(readJsonStorage<Record<string, number>>(chatReadKey, {}));
    setAlertsMuted(readJsonStorage<boolean>(alertsMuteKey, false));
    setMutedSenderKeys(readJsonStorage<string[]>(mutedSendersKey, []));

    const storedPostsTs = readJsonStorage<number | null>(postsReadKey, null);
    if (storedPostsTs === null) {
      const now = Date.now();
      setLastPostsReadAt(now);
      writeJsonStorage(postsReadKey, now);
    } else {
      setLastPostsReadAt(storedPostsTs);
    }
  }, [chatReadKey, alertsMuteKey, mutedSendersKey, postsReadKey]);

  const groupMap = useMemo(
    () => new Map(groups.map((g) => [g.id, g])),
    [groups]
  );

  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  const mutedSet = useMemo(() => new Set(mutedSenderKeys), [mutedSenderKeys]);

  const isMyMessage = useCallback(
    (m: Message): boolean => {
      if (isAdmin) return m.is_admin;
      return Boolean(
        !m.is_admin && currentMemberId && m.sender_member_id === currentMemberId
      );
    },
    [isAdmin, currentMemberId]
  );

  const isMyPost = useCallback(
    (p: Pick<Post, 'is_admin' | 'author_member_id'>): boolean => {
      if (isAdmin) return p.is_admin;
      return Boolean(
        !p.is_admin && currentMemberId && p.author_member_id === currentMemberId
      );
    },
    [isAdmin, currentMemberId]
  );

  const getChannelKeyForMessage = useCallback(
    (m: Message, semesterIdFilter?: string): string | null => {
      // Chat Geral
      if (
        m.recipient_group_id === null &&
        m.recipient_member_id === null &&
        !m.recipient_is_admin
      ) {
        if (semesterIdFilter && m.semester_id && m.semester_id !== semesterIdFilter) {
          return null;
        }
        return 'general';
      }

      if (isAdmin) {
        if (m.recipient_group_id) {
          const targetGroup = groupMap.get(m.recipient_group_id);
          if (!targetGroup) return null;
          if (semesterIdFilter && targetGroup.semester_id !== semesterIdFilter) {
            return null;
          }
          return `group:${m.recipient_group_id}`;
        }

        const dmMemberId = m.is_admin
          ? m.recipient_member_id
          : m.recipient_is_admin
            ? m.sender_member_id
            : null;

        if (dmMemberId) {
          const member = memberMap.get(dmMemberId);
          if (!member) return null;
          const mGroup = groupMap.get(member.group_id);
          if (semesterIdFilter && mGroup && mGroup.semester_id !== semesterIdFilter) {
            return null;
          }
          return `member:${dmMemberId}`;
        }

        return null;
      }

      if (!currentMemberId || !currentGroupId) return null;

      // DM com Admin
      if (
        (m.sender_member_id === currentMemberId && m.recipient_is_admin) ||
        (m.is_admin && m.recipient_member_id === currentMemberId)
      ) {
        return 'admin';
      }

      const senderGroupId = m.sender_member_id
        ? memberMap.get(m.sender_member_id)?.group_id
        : undefined;

      // Mensagens entre grupos
      if (m.recipient_group_id) {
        let targetGroupId: string | null = null;

        if (m.recipient_group_id === currentGroupId) {
          if (m.is_admin || senderGroupId === currentGroupId) {
            targetGroupId = currentGroupId;
          } else if (senderGroupId) {
            targetGroupId = senderGroupId;
          }
        } else if (senderGroupId === currentGroupId) {
          targetGroupId = m.recipient_group_id;
        }

        if (!targetGroupId) return null;
        const targetGroup = groupMap.get(targetGroupId);
        if (!targetGroup) return null;
        if (semesterIdFilter && targetGroup.semester_id !== semesterIdFilter) {
          return null;
        }
        return `group:${targetGroupId}`;
      }

      // DM entre integrantes
      const otherMemberId =
        m.recipient_member_id === currentMemberId
          ? m.sender_member_id
          : m.sender_member_id === currentMemberId
            ? m.recipient_member_id
            : null;

      if (otherMemberId) {
        const otherMember = memberMap.get(otherMemberId);
        if (!otherMember) return null;
        const otherGroup = groupMap.get(otherMember.group_id);
        if (semesterIdFilter && otherGroup && otherGroup.semester_id !== semesterIdFilter) {
          return null;
        }
        return `member:${otherMemberId}`;
      }

      return null;
    },
    [isAdmin, currentMemberId, currentGroupId, groupMap, memberMap]
  );

  const dismissToast = useCallback((toastId: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== toastId));
  }, []);

  // Dispara som discreto + toast visual para novas publicações e GameJams
  const triggerIncomingPostAlert = useCallback(
    (incoming: Post) => {
      if (isMyPost(incoming)) return;
      if (alertsMutedRef.current) return;

      const senderKey = incoming.is_admin
        ? 'admin'
        : incoming.author_member_id
          ? getMemberSenderKey(incoming.author_member_id)
          : null;

      if (senderKey && mutedSenderKeysRef.current.includes(senderKey)) {
        return;
      }

      // Se o usuário já está olhando a aba de Publicações com a janela ativa, evita popup redundante
      if (
        locationPathRef.current === '/publicacoes' &&
        document.visibilityState === 'visible'
      ) {
        return;
      }

      const authorMember = incoming.author_member_id
        ? membersRef.current.find((m) => m.id === incoming.author_member_id)
        : undefined;

      const authorName = incoming.is_admin
        ? 'Admin / CDG'
        : (authorMember?.name ?? 'Integrante do clube');

      playPostChime();

      const toast: PostToast = {
        kind: 'post',
        id: `post-${incoming.id}`,
        category: incoming.category,
        title: incoming.title,
        preview: incoming.content,
        authorName,
        senderKey,
        isAdminAuthor: incoming.is_admin,
      };

      setToasts((prev) => [toast, ...prev.filter((t) => t.id !== toast.id)].slice(0, 3));

      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== toast.id));
      }, 7500);
    },
    [isMyPost]
  );

  // Carrega dados de publicações (para todos os usuários)
  const loadPostsMeta = useCallback(async () => {
    const { data } = await supabase
      .from('posts')
      .select('id, created_at, is_admin, author_member_id')
      .order('created_at', { ascending: false })
      .limit(100);

    if (data) {
      setPostsMeta(
        data as Pick<Post, 'id' | 'created_at' | 'is_admin' | 'author_member_id'>[]
      );
    }
  }, []);

  useEffect(() => {
    void loadPostsMeta();

    const channel = supabase
      .channel(`global-posts-badge-realtime-${actorKey}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'posts' },
        (payload) => {
          const incoming = payload.new as Post;
          const alreadyExists = postsMetaRef.current.some((p) => p.id === incoming.id);

          if (!alreadyExists) {
            setPostsMeta((prev) => {
              if (prev.some((p) => p.id === incoming.id)) return prev;
              return [
                {
                  id: incoming.id,
                  created_at: incoming.created_at,
                  is_admin: incoming.is_admin,
                  author_member_id: incoming.author_member_id,
                },
                ...prev,
              ];
            });
            triggerIncomingPostAlert(incoming);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'posts' },
        (payload) => {
          const deletedId = (payload.old as { id?: string }).id;
          if (!deletedId) return;
          setPostsMeta((prev) => prev.filter((p) => p.id !== deletedId));
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [actorKey, loadPostsMeta, triggerIncomingPostAlert]);

  const markPostsAsRead = useCallback(() => {
    const latestPostTime = postsMeta[0]
      ? new Date(postsMeta[0].created_at).getTime()
      : 0;
    const nextTs = Math.max(Date.now(), latestPostTime);

    setLastPostsReadAt((prev) => {
      if (prev >= nextTs) return prev;
      writeJsonStorage(postsReadKey, nextTs);
      return nextTs;
    });
  }, [postsMeta, postsReadKey]);

  // Zera automaticamente a badge de publicações enquanto estiver em /publicacoes
  useEffect(() => {
    if (location.pathname === '/publicacoes') {
      markPostsAsRead();
    }
  }, [location.pathname, postsMeta.length, markPostsAsRead]);

  const unreadPostsCount = useMemo(() => {
    if (location.pathname === '/publicacoes') return 0;

    let count = 0;
    for (const post of postsMeta) {
      if (isMyPost(post)) continue;

      const senderKey = post.is_admin
        ? 'admin'
        : post.author_member_id
          ? getMemberSenderKey(post.author_member_id)
          : null;
      if (senderKey && mutedSet.has(senderKey)) continue;

      if (new Date(post.created_at).getTime() > lastPostsReadAt) {
        count += 1;
      }
    }
    return count;
  }, [location.pathname, postsMeta, isMyPost, mutedSet, lastPostsReadAt]);

  // Carrega semestres, grupos, integrantes e mensagens para o chat
  const refreshChatData = useCallback(async () => {
    if (!canUseChat) {
      setSemesters([]);
      setGroups([]);
      setMembers([]);
      setMessages([]);
      setChatReady(true);
      return;
    }

    const [semRes, grpRes, memRes, msgRes] = await Promise.all([
      supabase.from('semesters').select('*').order('created_at', { ascending: false }),
      supabase.from('groups').select('*').order('name', { ascending: true }),
      supabase
        .from('members')
        .select('*')
        .eq('is_active', true)
        .order('name', { ascending: true }),
      supabase
        .from('messages')
        .select('*')
        .order('created_at', { ascending: true })
        .limit(400),
    ]);

    if (!semRes.error) setSemesters((semRes.data ?? []) as Semester[]);
    if (!grpRes.error) setGroups((grpRes.data ?? []) as Group[]);
    if (!memRes.error) setMembers((memRes.data ?? []) as Member[]);
    if (!msgRes.error) setMessages((msgRes.data ?? []) as Message[]);
    setChatReady(true);
  }, [canUseChat]);

  useEffect(() => {
    setChatReady(false);
    void refreshChatData();
  }, [refreshChatData]);

  // Dispara som discreto + toast visual ao receber nova mensagem
  const triggerIncomingMessageAlert = useCallback(
    (incoming: Message) => {
      if (isMyMessage(incoming)) return;

      const senderKey = getSenderKeyFromMessage(incoming);
      if (alertsMutedRef.current || mutedSenderKeysRef.current.includes(senderKey)) {
        return;
      }

      const channelKey = getChannelKeyForMessage(incoming);
      if (!channelKey) return;

      const viewing = activeChatViewRef.current;
      if (
        viewing &&
        viewing.channelKey === channelKey &&
        document.visibilityState === 'visible'
      ) {
        return;
      }

      const currentGroups = groupsRef.current;
      const currentMembers = membersRef.current;

      const senderMember = incoming.sender_member_id
        ? currentMembers.find((m) => m.id === incoming.sender_member_id)
        : undefined;
      const senderGroup = senderMember
        ? currentGroups.find((g) => g.id === senderMember.group_id)
        : undefined;

      let target: ChatTarget = { type: 'general' };
      let channelLabel = 'Chat Geral';
      let targetSemesterId: string | null = incoming.semester_id;

      if (channelKey === 'admin') {
        target = { type: 'admin' };
        channelLabel = 'Mensagem do Admin';
      } else if (channelKey.startsWith('group:')) {
        const gId = channelKey.slice('group:'.length);
        const grp = currentGroups.find((g) => g.id === gId);
        target = { type: 'group', groupId: gId };
        channelLabel = grp ? `Grupo • ${grp.name}` : 'Troca entre Grupos';
        targetSemesterId = grp?.semester_id ?? incoming.semester_id;
      } else if (channelKey.startsWith('member:')) {
        const mId = channelKey.slice('member:'.length);
        const mem = currentMembers.find((m) => m.id === mId);
        const memGrp = mem
          ? currentGroups.find((g) => g.id === mem.group_id)
          : undefined;
        target = { type: 'member', memberId: mId };
        channelLabel = 'Mensagem Direta';
        targetSemesterId = memGrp?.semester_id ?? incoming.semester_id;
      }

      playMessageChime();

      const toast: MessageToast = {
        kind: 'message',
        id: `msg-${incoming.id}`,
        senderName: incoming.is_admin
          ? 'Admin / CDG'
          : (senderMember?.name ?? 'Integrante'),
        senderKey,
        senderIsAdmin: incoming.is_admin,
        accentColor: incoming.is_admin
          ? '#a78bfa'
          : (senderGroup?.accent_color ?? '#8b5cf6'),
        channelLabel,
        preview: incoming.attachment_name
          ? `${incoming.content} (${incoming.attachment_name})`
          : incoming.content,
        target,
        semesterId: targetSemesterId,
      };

      setToasts((prev) => [toast, ...prev.filter((t) => t.id !== toast.id)].slice(0, 3));

      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== toast.id));
      }, 6500);
    },
    [isMyMessage, getChannelKeyForMessage]
  );

  // Assinatura Realtime global de mensagens
  useEffect(() => {
    if (!canUseChat) return;

    const channel = supabase
      .channel(`global-messages-realtime-${actorKey}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const incoming = payload.new as Message;
          const alreadyExists = messagesRef.current.some((m) => m.id === incoming.id);

          if (!alreadyExists) {
            setMessages((prev) =>
              prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
            );
            triggerIncomingMessageAlert(incoming);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'messages' },
        (payload) => {
          const deletedId = (payload.old as { id?: string }).id;
          if (!deletedId) return;
          setMessages((prev) => prev.filter((m) => m.id !== deletedId));
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [canUseChat, actorKey, triggerIncomingMessageAlert]);

  const addLocalMessage = useCallback((created: Message) => {
    setMessages((prev) =>
      prev.some((m) => m.id === created.id) ? prev : [...prev, created]
    );
  }, []);

  const removeLocalMessage = useCallback((id: string) => {
    setMessages((prev) => prev.filter((m) => m.id !== id));
  }, []);

  const markChannelAsRead = useCallback(
    (channelKey: string, latestIso?: string) => {
      const msgTime = latestIso ? new Date(latestIso).getTime() : 0;
      const nextTs = Math.max(Date.now(), msgTime);

      setLastReadMap((prev) => {
        if ((prev[channelKey] ?? 0) >= nextTs) return prev;
        const updated = { ...prev, [channelKey]: nextTs };
        writeJsonStorage(chatReadKey, updated);
        return updated;
      });
    },
    [chatReadKey]
  );

  const markAllChannelsAsRead = useCallback(
    (semesterId?: string) => {
      const now = Date.now();
      setLastReadMap((prev) => {
        const updated = { ...prev };
        for (const m of messages) {
          const key = getChannelKeyForMessage(m, semesterId);
          if (!key) continue;
          const msgTime = new Date(m.created_at).getTime();
          updated[key] = Math.max(updated[key] ?? 0, now, msgTime);
        }
        writeJsonStorage(chatReadKey, updated);
        return updated;
      });
    },
    [messages, getChannelKeyForMessage, chatReadKey]
  );

  const getUnreadCountsForSemester = useCallback(
    (semesterId: string, activeKey?: string | null) => {
      const counts: Record<string, number> = {};
      let total = 0;

      for (const m of messages) {
        if (isMyMessage(m)) continue;
        if (mutedSet.has(getSenderKeyFromMessage(m))) continue;

        const key = getChannelKeyForMessage(m, semesterId);
        if (!key) continue;
        if (activeKey && key === activeKey) continue;

        const msgTime = new Date(m.created_at).getTime();
        const lastRead = lastReadMap[key] ?? 0;

        if (msgTime > lastRead) {
          counts[key] = (counts[key] ?? 0) + 1;
          total += 1;
        }
      }

      return { unreadCounts: counts, totalUnread: total };
    },
    [messages, isMyMessage, mutedSet, getChannelKeyForMessage, lastReadMap]
  );

  const totalUnreadChat = useMemo(() => {
    if (!canUseChat) return 0;

    let total = 0;
    for (const m of messages) {
      if (isMyMessage(m)) continue;
      if (mutedSet.has(getSenderKeyFromMessage(m))) continue;

      const key = getChannelKeyForMessage(m);
      if (!key) continue;
      if (activeChatView && activeChatView.channelKey === key) continue;

      const msgTime = new Date(m.created_at).getTime();
      const lastRead = lastReadMap[key] ?? 0;

      if (msgTime > lastRead) {
        total += 1;
      }
    }
    return total;
  }, [
    canUseChat,
    messages,
    isMyMessage,
    mutedSet,
    getChannelKeyForMessage,
    activeChatView,
    lastReadMap,
  ]);

  const toggleAlertsMuted = useCallback(() => {
    setAlertsMuted((prev) => {
      const next = !prev;
      writeJsonStorage(alertsMuteKey, next);
      if (next) {
        setToasts([]);
      }
      return next;
    });
  }, [alertsMuteKey]);

  const isSenderMuted = useCallback(
    (senderKey: string) => mutedSet.has(senderKey),
    [mutedSet]
  );

  const toggleMuteSender = useCallback(
    (senderKey: string) => {
      setMutedSenderKeys((prev) => {
        const exists = prev.includes(senderKey);
        const next = exists
          ? prev.filter((k) => k !== senderKey)
          : [...prev, senderKey];
        writeJsonStorage(mutedSendersKey, next);
        return next;
      });
      setToasts((prev) => prev.filter((t) => t.senderKey !== senderKey));
    },
    [mutedSendersKey]
  );

  return (
    <NotificationContext.Provider
      value={{
        semesters,
        groups,
        members,
        messages,
        chatReady,
        refreshChatData,
        addLocalMessage,
        removeLocalMessage,
        unreadPostsCount,
        totalUnreadChat,
        getUnreadCountsForSemester,
        getChannelKeyForMessage,
        setActiveChatView,
        markChannelAsRead,
        markAllChannelsAsRead,
        markPostsAsRead,
        alertsMuted,
        toggleAlertsMuted,
        mutedSenderKeys,
        isSenderMuted,
        toggleMuteSender,
        toasts,
        dismissToast,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications deve ser usado dentro de um NotificationProvider');
  }
  return ctx;
}