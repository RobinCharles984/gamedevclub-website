import { useMemo } from 'react';
import {
  CheckCheck,
  Hash,
  Search,
  Shield,
  User,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  getMemberSenderKey,
  type ChatTarget,
} from '../../contexts/NotificationContext';
import type { Group, Member, Semester } from '../../types/database';

interface DirectorySidebarProps {
  semesters: Semester[];
  selectedSemesterId: string;
  onSelectSemester: (semesterId: string) => void;
  groups: Group[];
  members: Member[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedTarget: ChatTarget;
  onSelectTarget: (target: ChatTarget) => void;
  unreadCounts: Record<string, number>;
  totalUnread: number;
  onMarkAllRead: () => void;
  isSenderMuted: (senderKey: string) => boolean;
  onToggleMuteSender: (senderKey: string) => void;
  isAdmin: boolean;
  currentMemberId?: string;
  currentGroupId?: string;
}

function UnreadBadge({ count, active }: { count: number; active: boolean }) {
  if (count <= 0) return null;
  return (
    <span
      className={`ml-auto inline-flex min-w-[20px] shrink-0 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
        active
          ? 'bg-white text-violet-700'
          : 'bg-violet-600 text-white shadow-sm shadow-violet-950'
      }`}
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}

export function DirectorySidebar({
  semesters,
  selectedSemesterId,
  onSelectSemester,
  groups,
  members,
  searchQuery,
  onSearchChange,
  selectedTarget,
  onSelectTarget,
  unreadCounts,
  totalUnread,
  onMarkAllRead,
  isSenderMuted,
  onToggleMuteSender,
  isAdmin,
  currentMemberId,
  currentGroupId,
}: DirectorySidebarProps) {
  const groupMap = useMemo(
    () => new Map(groups.map((g) => [g.id, g])),
    [groups]
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredGroups = useMemo(() => {
    const sorted = [...groups].sort((a, b) => {
      if (a.id === currentGroupId) return -1;
      if (b.id === currentGroupId) return 1;
      return a.name.localeCompare(b.name);
    });

    if (!normalizedQuery) return sorted;

    return sorted.filter((group) => {
      const matchGroup = group.name.toLowerCase().includes(normalizedQuery);
      const matchMember = members.some(
        (m) =>
          m.group_id === group.id &&
          m.name.toLowerCase().includes(normalizedQuery)
      );
      return matchGroup || matchMember;
    });
  }, [groups, members, normalizedQuery, currentGroupId]);

  const filteredMembers = useMemo(() => {
    const others = members
      .filter((m) => m.id !== currentMemberId)
      .sort((a, b) => a.name.localeCompare(b.name));

    if (!normalizedQuery) return others;

    return others.filter((member) => {
      const groupName = groupMap.get(member.group_id)?.name.toLowerCase() ?? '';
      return (
        member.name.toLowerCase().includes(normalizedQuery) ||
        groupName.includes(normalizedQuery)
      );
    });
  }, [members, currentMemberId, normalizedQuery, groupMap]);

  const generalUnread = unreadCounts.general ?? 0;
  const adminUnread = unreadCounts.admin ?? 0;
  const adminMuted = isSenderMuted('admin');

  return (
    <aside className="flex h-full flex-col border-zinc-800 bg-zinc-900/60 lg:border-r">
      {/* Filtro de semestre, busca e marcar tudo como lido */}
      <div className="space-y-3 border-b border-zinc-800 p-4">
        {semesters.length > 0 && (
          <select
            value={selectedSemesterId}
            onChange={(e) => onSelectSemester(e.target.value)}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-200 outline-none focus:border-violet-500"
            aria-label="Semestre do diretório"
          >
            {semesters.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} • {s.engine} {s.is_active ? '(Atual)' : ''}
              </option>
            ))}
          </select>
        )}

        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar grupo ou integrante..."
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2 pr-3 pl-9 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-violet-500"
          />
        </div>

        {totalUnread > 0 && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-violet-500/30 bg-violet-500/10 py-1.5 text-[11px] font-semibold text-violet-300 transition hover:bg-violet-500/20"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Marcar tudo como lido ({totalUnread})
          </button>
        )}
      </div>

      {/* Lista rolável */}
      <div className="flex-1 space-y-5 overflow-y-auto p-3">
        {/* Canais fixos */}
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => onSelectTarget({ type: 'general' })}
            className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition ${
              selectedTarget.type === 'general'
                ? 'bg-violet-600 text-white shadow'
                : 'text-zinc-300 hover:bg-zinc-800/80'
            }`}
          >
            <Hash className="h-4 w-4 shrink-0" />
            <div className="min-w-0 flex-1">
              <span className="block truncate">Chat Geral do Clube</span>
              <span
                className={`block truncate text-[10px] font-normal ${
                  selectedTarget.type === 'general' ? 'text-violet-200' : 'text-zinc-500'
                }`}
              >
                Ideias, dúvidas e troca livre
              </span>
            </div>
            <UnreadBadge
              count={generalUnread}
              active={selectedTarget.type === 'general'}
            />
          </button>

          {/* Canal direto com Admin (para integrantes) */}
          {!isAdmin && (
            <div
              className={`group flex items-center gap-1 rounded-xl pr-1.5 transition ${
                selectedTarget.type === 'admin'
                  ? 'bg-violet-600 text-white shadow'
                  : 'text-zinc-300 hover:bg-zinc-800/80'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectTarget({ type: 'admin' })}
                className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2.5 text-left text-xs font-semibold"
              >
                <Shield
                  className={`h-4 w-4 shrink-0 ${
                    selectedTarget.type === 'admin' ? 'text-white' : 'text-violet-400'
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <span className="block truncate">Admin / Organização</span>
                  <span
                    className={`block truncate text-[10px] font-normal ${
                      selectedTarget.type === 'admin'
                        ? 'text-violet-200'
                        : 'text-zinc-500'
                    }`}
                  >
                    {adminMuted ? 'Alertas silenciados' : 'Falar direto com o Admin'}
                  </span>
                </div>
                <UnreadBadge
                  count={adminUnread}
                  active={selectedTarget.type === 'admin'}
                />
              </button>

              <button
                type="button"
                onClick={() => onToggleMuteSender('admin')}
                className={`rounded-lg p-1.5 transition ${
                  adminMuted
                    ? 'text-amber-300 hover:bg-black/20'
                    : 'text-zinc-500 opacity-0 group-hover:opacity-100 hover:bg-black/20 hover:text-zinc-200'
                }`}
                title={
                  adminMuted
                    ? 'Reativar alertas do Admin'
                    : 'Silenciar alertas do Admin'
                }
              >
                {adminMuted ? (
                  <VolumeX className="h-3.5 w-3.5" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          )}
        </div>

        {/* Grupos */}
        <div>
          <div className="mb-1.5 flex items-center justify-between px-2">
            <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              <Users className="h-3 w-3" />
              Grupos ({filteredGroups.length})
            </span>
          </div>

          {filteredGroups.length === 0 ? (
            <p className="px-2 py-2 text-xs text-zinc-500">Nenhum grupo encontrado.</p>
          ) : (
            <div className="space-y-1">
              {filteredGroups.map((group) => {
                const isSelected =
                  selectedTarget.type === 'group' && selectedTarget.groupId === group.id;
                const isMyGroup = group.id === currentGroupId;
                const count = members.filter((m) => m.group_id === group.id).length;
                const unread = unreadCounts[`group:${group.id}`] ?? 0;

                return (
                  <button
                    key={group.id}
                    type="button"
                    onClick={() => onSelectTarget({ type: 'group', groupId: group.id })}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left transition ${
                      isSelected
                        ? 'bg-violet-600/20 text-violet-100 ring-1 ring-violet-500/50'
                        : 'text-zinc-300 hover:bg-zinc-800/70'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: group.accent_color }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-semibold">{group.name}</span>
                        {isMyGroup && (
                          <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-violet-300">
                            Seu grupo
                          </span>
                        )}
                      </div>
                      <span className="block truncate text-[10px] text-zinc-500">
                        {isAdmin
                          ? 'Canal do grupo'
                          : isMyGroup
                            ? 'Chat interno'
                            : 'Trocar projetos e papo'}{' '}
                        • {count} dev(s)
                      </span>
                    </div>
                    <UnreadBadge count={unread} active={false} />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Integrantes (DM) com botão de silenciar */}
        <div>
          <div className="mb-1.5 flex items-center justify-between px-2">
            <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              <User className="h-3 w-3" />
              Integrantes ({filteredMembers.length})
            </span>
          </div>

          {filteredMembers.length === 0 ? (
            <p className="px-2 py-2 text-xs text-zinc-500">Nenhum integrante encontrado.</p>
          ) : (
            <div className="space-y-1">
              {filteredMembers.map((member) => {
                const isSelected =
                  selectedTarget.type === 'member' &&
                  selectedTarget.memberId === member.id;
                const memberGroup = groupMap.get(member.group_id);
                const unread = unreadCounts[`member:${member.id}`] ?? 0;
                const senderKey = getMemberSenderKey(member.id);
                const muted = isSenderMuted(senderKey);

                return (
                  <div
                    key={member.id}
                    className={`group flex items-center gap-1 rounded-xl pr-1.5 transition ${
                      isSelected
                        ? 'bg-violet-600/20 text-violet-100 ring-1 ring-violet-500/50'
                        : 'text-zinc-300 hover:bg-zinc-800/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onSelectTarget({ type: 'member', memberId: member.id })
                      }
                      className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2 text-left"
                    >
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-950 text-[11px] font-bold text-zinc-300 ring-1 ring-zinc-800">
                        {member.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-medium">
                          {member.name}
                        </span>
                        {memberGroup && (
                          <span className="flex items-center gap-1 truncate text-[10px] text-zinc-500">
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: memberGroup.accent_color }}
                            />
                            {memberGroup.name}
                          </span>
                        )}
                      </div>
                      <UnreadBadge count={unread} active={false} />
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleMuteSender(senderKey)}
                      className={`rounded-lg p-1.5 transition ${
                        muted
                          ? 'text-amber-400 hover:bg-zinc-800'
                          : 'text-zinc-500 opacity-0 group-hover:opacity-100 hover:bg-zinc-800 hover:text-zinc-200'
                      }`}
                      title={
                        muted
                          ? `Reativar alertas de ${member.name}`
                          : `Silenciar alertas de ${member.name}`
                      }
                    >
                      {muted ? (
                        <VolumeX className="h-3.5 w-3.5" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}