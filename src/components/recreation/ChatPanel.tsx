import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  ArrowLeft,
  Download,
  FileArchive,
  FolderOpen,
  Hash,
  Loader2,
  Paperclip,
  Send,
  Shield,
  Trash2,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  getMemberSenderKey,
  getSenderKeyFromMessage,
  type ChatTarget,
} from '../../contexts/NotificationContext';
import type { Group, Member, Message } from '../../types/database';

interface ChatPanelProps {
  semesterId: string;
  target: ChatTarget;
  messages: Message[];
  groupMap: Map<string, Group>;
  memberMap: Map<string, Member>;
  currentMemberId?: string;
  currentGroupId?: string;
  isAdmin: boolean;
  totalUnread: number;
  isSenderMuted: (senderKey: string) => boolean;
  onToggleMuteSender: (senderKey: string) => void;
  onBackMobile: () => void;
  onMessageDeleted: (messageId: string) => void;
  onMessageSent: (message: Message) => void;
}

const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024; // 25 MB
const IMAGE_REGEX = /\.(png|jpe?g|webp|gif)$/i;
const ENGINE_FILE_REGEX = /\.(yyz|yyp|unitypackage|uproject|zip)$/i;

function buildDownloadUrl(rawUrl: string, fileName: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.pathname.includes('/storage/v1/object/public/')) {
      parsed.searchParams.set('download', fileName);
      return parsed.toString();
    }
    return rawUrl;
  } catch {
    return rawUrl;
  }
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (typeof err === 'object' && err !== null && 'message' in err) {
    return String((err as { message: unknown }).message);
  }
  return fallback;
}

export function ChatPanel({
  semesterId,
  target,
  messages,
  groupMap,
  memberMap,
  currentMemberId,
  currentGroupId,
  isAdmin,
  totalUnread,
  isSenderMuted,
  onToggleMuteSender,
  onBackMobile,
  onMessageDeleted,
  onMessageSent,
}: ChatPanelProps) {
  const [content, setContent] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [onlyFiles, setOnlyFiles] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const visibleMessages = onlyFiles
    ? messages.filter((m) => Boolean(m.attachment_url))
    : messages;

  useEffect(() => {
    setError(null);
    setOnlyFiles(false);
  }, [target]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [visibleMessages.length, target]);

  // Chave do remetente caso o canal atual seja uma conversa direta com alguém
  const directTargetSenderKey =
    target.type === 'admin'
      ? 'admin'
      : target.type === 'member'
        ? getMemberSenderKey(target.memberId)
        : null;

  const isDirectTargetMuted = directTargetSenderKey
    ? isSenderMuted(directTargetSenderKey)
    : false;

  const headerInfo = (() => {
    if (target.type === 'general') {
      return {
        title: 'Chat Geral do Clube',
        subtitle:
          'Espaço aberto para trocar ideias, dúvidas e assets entre todos os grupos.',
        icon: Hash,
        accent: '#8b5cf6',
      };
    }

    if (target.type === 'admin') {
      return {
        title: 'Admin / Organização',
        subtitle: 'Canal direto e privado com o administrador do GameDevClub.',
        icon: Shield,
        accent: '#a78bfa',
      };
    }

    if (target.type === 'group') {
      const group = groupMap.get(target.groupId);
      const isInternal = target.groupId === currentGroupId;
      return {
        title: group?.name ?? 'Grupo',
        subtitle: isAdmin
          ? 'Mensagens e avisos direcionados a este grupo'
          : isInternal
            ? 'Chat interno e avisos do seu grupo'
            : 'Canal direto para trocar projetos, builds e arquivos com este grupo',
        icon: Users,
        accent: group?.accent_color ?? '#8b5cf6',
      };
    }

    const member = memberMap.get(target.memberId);
    const memberGroup = member ? groupMap.get(member.group_id) : undefined;
    return {
      title: member?.name ?? 'Integrante',
      subtitle: memberGroup
        ? `Mensagem direta • ${memberGroup.name}`
        : 'Mensagem direta',
      icon: User,
      accent: memberGroup?.accent_color ?? '#8b5cf6',
    };
  })();

  const HeaderIcon = headerInfo.icon;
  const canSend = isAdmin || Boolean(currentMemberId);

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    setError(null);
    const picked = e.target.files?.[0] ?? null;
    e.target.value = '';
    if (!picked) return;

    if (picked.size > MAX_ATTACHMENT_BYTES) {
      setError('O anexo deve ter no máximo 25 MB. Para arquivos maiores, envie um link.');
      return;
    }

    setFile(picked);
  }

  async function sendMessage() {
    if (!canSend) return;
    const trimmed = content.trim();
    if (!trimmed && !file) return;

    setSending(true);
    setError(null);

    try {
      let attachmentUrl: string | null = null;
      let attachmentName: string | null = null;

      if (file) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const senderFolder = isAdmin ? 'admin' : (currentMemberId ?? 'member');
        const path = `${semesterId || 'geral'}/${senderFolder}/${Date.now()}-${safeName}`;

        const { error: uploadErr } = await supabase.storage
          .from('chat-attachments')
          .upload(path, file, { cacheControl: '3600', upsert: false });

        if (uploadErr) throw uploadErr;

        const { data: urlData } = supabase.storage
          .from('chat-attachments')
          .getPublicUrl(path);

        attachmentUrl = urlData.publicUrl;
        attachmentName = file.name;
      }

      const payload = {
        semester_id: semesterId || null,
        sender_member_id: isAdmin ? null : (currentMemberId ?? null),
        is_admin: isAdmin,
        recipient_group_id: target.type === 'group' ? target.groupId : null,
        recipient_member_id: target.type === 'member' ? target.memberId : null,
        recipient_is_admin: !isAdmin && target.type === 'admin',
        content: trimmed || `Enviou um arquivo: ${attachmentName}`,
        attachment_url: attachmentUrl,
        attachment_name: attachmentName,
      };

      const { data: inserted, error: insErr } = await supabase
        .from('messages')
        .insert(payload)
        .select('*')
        .single();

      if (insErr) throw insErr;

      setContent('');
      setFile(null);
      if (inserted) {
        onMessageSent(inserted as Message);
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Erro ao enviar mensagem.'));
    } finally {
      setSending(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    void sendMessage();
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  }

  async function handleDeleteMessage(msg: Message) {
    const ok = window.confirm('Apagar esta mensagem?');
    if (!ok) return;

    const { error: delErr } = await supabase.from('messages').delete().eq('id', msg.id);
    if (delErr) {
      setError(delErr.message);
      return;
    }
    onMessageDeleted(msg.id);
  }

  const filesCount = messages.filter((m) => Boolean(m.attachment_url)).length;

  return (
    <div className="flex h-full flex-col bg-zinc-950/60">
      {/* Cabeçalho do chat */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 bg-zinc-900/70 px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBackMobile}
            className="relative rounded-lg border border-zinc-800 p-1.5 text-zinc-300 hover:bg-zinc-800 lg:hidden"
            aria-label="Voltar ao diretório"
          >
            <ArrowLeft className="h-4 w-4" />
            {totalUnread > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-violet-600 px-1 text-[9px] font-bold text-white">
                {totalUnread > 9 ? '9+' : totalUnread}
              </span>
            )}
          </button>

          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-950 ring-1 ring-zinc-800"
            style={{ color: headerInfo.accent }}
          >
            <HeaderIcon className="h-4 w-4" />
          </div>

          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-zinc-100">
              {headerInfo.title}
            </h2>
            <p className="truncate text-[11px] text-zinc-400">{headerInfo.subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {directTargetSenderKey && (
            <button
              type="button"
              onClick={() => onToggleMuteSender(directTargetSenderKey)}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                isDirectTargetMuted
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/20'
                  : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-100'
              }`}
              title={
                isDirectTargetMuted
                  ? 'Reativar alertas deste usuário'
                  : 'Silenciar alertas deste usuário'
              }
            >
              {isDirectTargetMuted ? (
                <>
                  <VolumeX className="h-3.5 w-3.5" />
                  Silenciado
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5" />
                  Silenciar
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setOnlyFiles((prev) => !prev)}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
              onlyFiles
                ? 'border-violet-500/50 bg-violet-600/20 text-violet-200'
                : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <FileArchive className="h-3.5 w-3.5" />
            Só arquivos ({filesCount})
          </button>
        </div>
      </div>

      {/* Lista de mensagens */}
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {visibleMessages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center py-12 text-center">
            <HeaderIcon className="h-8 w-8 text-zinc-700" />
            <p className="mt-2 text-sm font-medium text-zinc-400">
              {onlyFiles
                ? 'Nenhum arquivo compartilhado nesta conversa ainda.'
                : 'Nenhuma mensagem aqui ainda.'}
            </p>
            {!onlyFiles && canSend && (
              <p className="mt-1 text-xs text-zinc-500">
                Envie uma mensagem ou anexe um projeto (.yyz / .zip), sprite ou imagem.
              </p>
            )}
          </div>
        ) : (
          visibleMessages.map((msg) => {
            const sender = msg.sender_member_id
              ? memberMap.get(msg.sender_member_id)
              : undefined;
            const senderGroup = sender ? groupMap.get(sender.group_id) : undefined;

            const isMine = isAdmin
              ? msg.is_admin
              : Boolean(
                  !msg.is_admin &&
                    currentMemberId &&
                    msg.sender_member_id === currentMemberId
                );
            const canDelete = isAdmin || isMine;
            const senderKey = getSenderKeyFromMessage(msg);
            const senderMuted = !isMine && isSenderMuted(senderKey);

            const fileName = msg.attachment_name ?? 'arquivo';
            const isImage = Boolean(msg.attachment_url && IMAGE_REGEX.test(fileName));
            const isEngineFile = Boolean(
              msg.attachment_url && ENGINE_FILE_REGEX.test(fileName)
            );

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                {/* Nome, silenciamento individual e exclusão */}
                <div className="mb-1 flex items-center gap-1.5 px-1 text-[11px] text-zinc-500">
                  {msg.is_admin ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-violet-300">
                      <Shield className="h-3 w-3" />
                      {isMine ? 'Você (Admin)' : 'Admin / CDG'}
                    </span>
                  ) : (
                    <>
                      {senderGroup && (
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: senderGroup.accent_color }}
                        />
                      )}
                      <span className="font-medium text-zinc-300">
                        {isMine ? 'Você' : (sender?.name ?? 'Integrante')}
                      </span>
                      {senderGroup && !isMine && (
                        <span className="text-zinc-500">• {senderGroup.name}</span>
                      )}
                    </>
                  )}

                  <span>
                    {new Date(msg.created_at).toLocaleTimeString('pt-BR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>

                  {!isMine && (
                    <button
                      type="button"
                      onClick={() => onToggleMuteSender(senderKey)}
                      className={`rounded p-0.5 transition ${
                        senderMuted
                          ? 'text-amber-400 hover:text-amber-300'
                          : 'text-zinc-600 hover:text-zinc-300'
                      }`}
                      title={
                        senderMuted
                          ? 'Usuário silenciado — clique para reativar alertas'
                          : 'Silenciar alertas deste usuário'
                      }
                    >
                      {senderMuted ? (
                        <VolumeX className="h-3 w-3" />
                      ) : (
                        <Volume2 className="h-3 w-3" />
                      )}
                    </button>
                  )}

                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteMessage(msg)}
                      className="rounded p-0.5 text-zinc-600 transition hover:text-red-400"
                      title="Apagar mensagem"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>

                {/* Bolha da mensagem */}
                <div
                  className={`max-w-[85%] rounded-2xl border px-3.5 py-2.5 text-xs leading-relaxed sm:max-w-[75%] ${
                    msg.is_admin
                      ? 'border-violet-500/50 bg-violet-600/25 text-zinc-100'
                      : isMine
                        ? 'border-violet-500/40 bg-violet-600/20 text-zinc-100'
                        : 'border-zinc-800 bg-zinc-900/90 text-zinc-200'
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">{msg.content}</p>

                  {msg.attachment_url && (
                    <div className="mt-2.5">
                      {isImage ? (
                        <a
                          href={msg.attachment_url}
                          target="_blank"
                          rel="noreferrer"
                          className="block overflow-hidden rounded-xl border border-zinc-800"
                        >
                          <img
                            src={msg.attachment_url}
                            alt={fileName}
                            className="max-h-60 w-full object-cover"
                          />
                        </a>
                      ) : (
                        <a
                          href={buildDownloadUrl(msg.attachment_url, fileName)}
                          download={fileName}
                          className="flex items-center justify-between gap-3 rounded-xl border border-zinc-700/80 bg-zinc-950/90 px-3 py-2.5 transition hover:border-emerald-500/50"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            {isEngineFile ? (
                              <FolderOpen className="h-4 w-4 shrink-0 text-emerald-400" />
                            ) : (
                              <FileArchive className="h-4 w-4 shrink-0 text-violet-400" />
                            )}
                            <div className="min-w-0">
                              <span className="block truncate font-medium text-zinc-100">
                                {fileName}
                              </span>
                              <span className="block text-[10px] text-zinc-500">
                                {isEngineFile
                                  ? 'Baixar / Abrir na engine'
                                  : 'Baixar anexo'}
                              </span>
                            </div>
                          </div>
                          <Download className="h-4 w-4 shrink-0 text-zinc-400" />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Área de envio */}
      <div className="border-t border-zinc-800 bg-zinc-900/70 p-3">
        {error && (
          <div className="mb-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleFormSubmit} className="space-y-2">
          {file && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-violet-500/30 bg-violet-500/10 px-3 py-1.5 text-xs text-violet-200">
              <div className="flex min-w-0 items-center gap-2">
                <Paperclip className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate font-medium">{file.name}</span>
                <span className="shrink-0 text-[10px] text-violet-300">
                  ({(file.size / (1024 * 1024)).toFixed(2)} MB)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setFile(null)}
                className="rounded p-0.5 hover:bg-violet-500/20"
                aria-label="Remover anexo"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="flex items-end gap-2">
            <input
              ref={fileInputRef}
              type="file"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-400 transition hover:border-violet-500 hover:text-violet-300"
              title="Anexar arquivo do projeto, sprite ou imagem (até 25 MB)"
            >
              <Paperclip className="h-4 w-4" />
            </button>

            <textarea
              rows={1}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                isAdmin
                  ? 'Enviar mensagem como Admin / CDG (ou anexe um arquivo)...'
                  : 'Digite uma mensagem ou anexe um projeto (.yyz, .zip, sprite)...'
              }
              className="max-h-28 min-h-[40px] flex-1 resize-none rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-violet-500"
            />

            <button
              type="submit"
              disabled={sending || (!content.trim() && !file)}
              className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white transition hover:bg-violet-500 disabled:bg-zinc-800 disabled:text-zinc-500"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">Enviar</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}