import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Loader2,
  Plus,
  Share2,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  Users,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type { Group, MemberWithCredential } from '../../types/database';

interface GroupsMembersTabProps {
  semesterId: string;
  semesterName: string;
}

const ACCENT_PALETTE = [
  '#8b5cf6',
  '#06b6d4',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#ec4899',
  '#3b82f6',
  '#84cc16',
];

function extractCredential(member: MemberWithCredential) {
  const raw = member.member_credentials as unknown;
  if (Array.isArray(raw)) {
    return (raw[0] as { access_code: string; auth_uid: string | null } | undefined) ?? null;
  }
  return (raw as { access_code: string; auth_uid: string | null } | null) ?? null;
}

export function GroupsMembersTab({ semesterId, semesterName }: GroupsMembersTabProps) {
  const [groups, setGroups] = useState<Group[]>([]);
  const [members, setMembers] = useState<MemberWithCredential[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Novo grupo
  const [groupName, setGroupName] = useState('');
  const [groupColor, setGroupColor] = useState(ACCENT_PALETTE[0]);
  const [creatingGroup, setCreatingGroup] = useState(false);

  // Novo integrante por grupo
  const [memberInputs, setMemberInputs] = useState<Record<string, string>>({});
  const [addingMemberGroupId, setAddingMemberGroupId] = useState<string | null>(null);

  // Feedback de cópia
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: groupsData, error: groupsError } = await supabase
        .from('groups')
        .select('*')
        .eq('semester_id', semesterId)
        .order('created_at', { ascending: true });

      if (groupsError) throw groupsError;
      const typedGroups = (groupsData ?? []) as Group[];
      setGroups(typedGroups);

      if (typedGroups.length === 0) {
        setMembers([]);
        return;
      }

      const groupIds = typedGroups.map((g) => g.id);
      const { data: membersData, error: membersError } = await supabase
        .from('members')
        .select('*, member_credentials(access_code, auth_uid)')
        .in('group_id', groupIds)
        .order('created_at', { ascending: true });

      if (membersError) throw membersError;
      setMembers((membersData ?? []) as MemberWithCredential[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar grupos.');
    } finally {
      setLoading(false);
    }
  }, [semesterId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleCreateGroup(e: FormEvent) {
    e.preventDefault();
    if (!groupName.trim()) return;

    setCreatingGroup(true);
    setError(null);
    try {
      const { error: insertError } = await supabase.from('groups').insert({
        semester_id: semesterId,
        name: groupName.trim(),
        accent_color: groupColor,
      });

      if (insertError) throw insertError;
      setGroupName('');
      setGroupColor(ACCENT_PALETTE[(groups.length + 1) % ACCENT_PALETTE.length]);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar grupo.');
    } finally {
      setCreatingGroup(false);
    }
  }

  async function handleDeleteGroup(group: Group) {
    const ok = window.confirm(
      `Excluir o grupo "${group.name}" e todos os seus integrantes?`
    );
    if (!ok) return;

    const { error: delError } = await supabase.from('groups').delete().eq('id', group.id);
    if (delError) {
      setError(delError.message);
      return;
    }
    await loadData();
  }

  async function handleAddMember(e: FormEvent, groupId: string) {
    e.preventDefault();
    const memberName = (memberInputs[groupId] ?? '').trim();
    if (!memberName) return;

    setAddingMemberGroupId(groupId);
    setError(null);
    try {
      const { error: rpcError } = await supabase.rpc('create_member_with_code', {
        p_group_id: groupId,
        p_name: memberName,
      });
      if (rpcError) throw rpcError;

      setMemberInputs((prev) => ({ ...prev, [groupId]: '' }));
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao adicionar integrante.');
    } finally {
      setAddingMemberGroupId(null);
    }
  }

  async function handleToggleActive(member: MemberWithCredential) {
    const nextActive = !member.is_active;
    if (!nextActive) {
      const ok = window.confirm(
        `Expulsar "${member.name}"? O código deixará de funcionar imediatamente.`
      );
      if (!ok) return;
    }

    const { error: updError } = await supabase
      .from('members')
      .update({ is_active: nextActive })
      .eq('id', member.id);

    if (updError) {
      setError(updError.message);
      return;
    }

    if (!nextActive) {
      await supabase
        .from('member_credentials')
        .update({ auth_uid: null })
        .eq('member_id', member.id);
    }

    await loadData();
  }

  async function handleDeleteMember(member: MemberWithCredential) {
    const ok = window.confirm(`Remover "${member.name}" permanentemente do banco?`);
    if (!ok) return;

    const { error: delError } = await supabase.from('members').delete().eq('id', member.id);
    if (delError) {
      setError(delError.message);
      return;
    }
    await loadData();
  }

  async function copyText(id: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
  }

  return (
    <div className="space-y-6">
      {/* Form criar grupo */}
      <form
        onSubmit={handleCreateGroup}
        className="flex flex-wrap items-end gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5"
      >
        <div className="min-w-[220px] flex-1">
          <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-400">
            Novo Grupo em {semesterName}
          </label>
          <input
            type="text"
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            placeholder="Ex: Equipe Pixel, Grupo Alpha..."
            required
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 outline-none focus:border-violet-500"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-400">
            Cor
          </label>
          <div className="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 p-2">
            {ACCENT_PALETTE.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setGroupColor(hex)}
                className={`h-6 w-6 rounded-full transition ${
                  groupColor === hex ? 'scale-110 ring-2 ring-white' : 'opacity-70 hover:opacity-100'
                }`}
                style={{ backgroundColor: hex }}
                aria-label={`Cor ${hex}`}
              />
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={creatingGroup}
          className="flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:opacity-60"
        >
          {creatingGroup ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Plus className="h-4 w-4" />
          )}
          Criar Grupo
        </button>
      </form>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-zinc-400">
          <Loader2 className="h-4 w-4 animate-spin" />
          Carregando grupos e integrantes...
        </div>
      ) : groups.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 p-10 text-center text-sm text-zinc-500">
          Nenhum grupo criado para {semesterName} ainda.
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {groups.map((group) => {
            const groupMembers = members.filter((m) => m.group_id === group.id);

            return (
              <div
                key={group.id}
                className="flex flex-col justify-between rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5"
              >
                <div>
                  {/* Cabeçalho do grupo */}
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-3.5 w-3.5 rounded-full"
                        style={{ backgroundColor: group.accent_color }}
                      />
                      <h3 className="text-base font-semibold text-zinc-100">{group.name}</h3>
                      <span className="flex items-center gap-1 rounded-full bg-zinc-950 px-2 py-0.5 text-xs text-zinc-400">
                        <Users className="h-3 w-3" />
                        {groupMembers.filter((m) => m.is_active).length}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleDeleteGroup(group)}
                      className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-red-500/10 hover:text-red-300"
                      title="Excluir grupo"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Lista de integrantes */}
                  {groupMembers.length === 0 ? (
                    <p className="mb-4 rounded-xl bg-zinc-950/70 px-3 py-4 text-center text-xs text-zinc-500">
                      Nenhum integrante adicionado.
                    </p>
                  ) : (
                    <ul className="mb-4 space-y-2">
                      {groupMembers.map((member) => {
                        const cred = extractCredential(member);
                        const code = cred?.access_code ?? '—';
                        const inviteLink = `${window.location.origin}/entrar?code=${code}`;
                        const whatsappMsg = `Fala ${member.name}! Seu acesso ao GameDevClub (${semesterName} • ${group.name}):\nLink direto: ${inviteLink}\nCódigo: ${code}`;

                        return (
                          <li
                            key={member.id}
                            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                              member.is_active
                                ? 'border-zinc-800 bg-zinc-950/70'
                                : 'border-red-500/20 bg-red-950/20 opacity-70'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`truncate text-sm font-medium ${
                                    member.is_active
                                      ? 'text-zinc-100'
                                      : 'text-zinc-400 line-through'
                                  }`}
                                >
                                  {member.name}
                                </span>
                                {cred?.auth_uid && member.is_active && (
                                  <span
                                    className="h-2 w-2 rounded-full bg-emerald-400"
                                    title="Já entrou no site"
                                  />
                                )}
                              </div>
                              <span className="font-mono text-xs text-violet-300">{code}</span>
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void copyText(`code-${member.id}`, code)}
                                className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-300 transition hover:border-zinc-700 hover:text-white"
                                title="Copiar código"
                              >
                                {copiedId === `code-${member.id}` ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => void copyText(`wa-${member.id}`, whatsappMsg)}
                                className="flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1.5 text-[11px] font-medium text-emerald-300 transition hover:bg-emerald-500/20"
                                title="Copiar convite para WhatsApp"
                              >
                                {copiedId === `wa-${member.id}` ? (
                                  <>
                                    <Check className="h-3 w-3" />
                                    Copiado
                                  </>
                                ) : (
                                  <>
                                    <Share2 className="h-3 w-3" />
                                    Convite
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => void handleToggleActive(member)}
                                className={`rounded-lg border p-1.5 transition ${
                                  member.is_active
                                    ? 'border-zinc-800 text-amber-400 hover:border-amber-500/40 hover:bg-amber-500/10'
                                    : 'border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10'
                                }`}
                                title={member.is_active ? 'Expulsar integrante' : 'Reativar integrante'}
                              >
                                {member.is_active ? (
                                  <UserX className="h-3.5 w-3.5" />
                                ) : (
                                  <UserCheck className="h-3.5 w-3.5" />
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => void handleDeleteMember(member)}
                                className="rounded-lg border border-zinc-800 p-1.5 text-zinc-500 transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
                                title="Excluir permanentemente"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                {/* Adicionar integrante */}
                <form
                  onSubmit={(e) => void handleAddMember(e, group.id)}
                  className="flex gap-2 border-t border-zinc-800/80 pt-3"
                >
                  <input
                    type="text"
                    value={memberInputs[group.id] ?? ''}
                    onChange={(e) =>
                      setMemberInputs((prev) => ({ ...prev, [group.id]: e.target.value }))
                    }
                    placeholder="Nome do integrante..."
                    required
                    className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-violet-500"
                  />
                  <button
                    type="submit"
                    disabled={addingMemberGroupId === group.id}
                    className="flex items-center gap-1.5 rounded-xl bg-zinc-800 px-3 py-2 text-xs font-medium text-zinc-100 transition hover:bg-violet-600 disabled:opacity-50"
                  >
                    {addingMemberGroupId === group.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <UserPlus className="h-3.5 w-3.5" />
                    )}
                    Adicionar
                  </button>
                </form>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}