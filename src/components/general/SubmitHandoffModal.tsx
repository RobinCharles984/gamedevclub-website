import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowRight,
  FileArchive,
  ImagePlus,
  Link2,
  Loader2,
  Lock,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type { Group, WeeklyHandoff } from '../../types/database';

interface SubmitHandoffModalProps {
  isOpen: boolean;
  semesterId: string;
  threadTitle: string;
  threadCoverUrl: string | null;
  handoff: WeeklyHandoff | null;
  groups: Group[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}

const MAX_FILE_BYTES = 50 * 1024 * 1024; // 50 MB
const MAX_COVER_BYTES = 5 * 1024 * 1024; // 5 MB

function getFileExtension(fileName: string): string | null {
  const match = fileName.match(/\.([a-zA-Z0-9]+)$/);
  return match ? `.${match[1].toLowerCase()}` : null;
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (typeof err === 'object' && err !== null && 'message' in err) {
    return String((err as { message: unknown }).message);
  }
  return fallback;
}

export function SubmitHandoffModal({
  isOpen,
  semesterId,
  threadTitle,
  threadCoverUrl,
  handoff,
  groups,
  onClose,
  onSaved,
}: SubmitHandoffModalProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [existingFileUrl, setExistingFileUrl] = useState<string | null>(
    handoff?.project_file_url ?? null
  );
  const [existingFormat, setExistingFormat] = useState<string | null>(
    handoff?.file_format ?? null
  );

  // Thumbnail do projeto
  const [selectedCover, setSelectedCover] = useState<File | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(threadCoverUrl);
  const [coverRemoved, setCoverRemoved] = useState(false);

  const [externalUrl, setExternalUrl] = useState(handoff?.external_url ?? '');
  const [passedToGroupId, setPassedToGroupId] = useState(
    handoff?.passed_to_group_id ?? ''
  );
  const [allowOpenProject, setAllowOpenProject] = useState(
    handoff?.allow_open_project ?? true
  );
  const [notes, setNotes] = useState(handoff?.notes ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedCover) return;
    const objectUrl = URL.createObjectURL(selectedCover);
    setCoverPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [selectedCover]);

  if (!isOpen || !handoff) return null;

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setSelectedFile(null);
      setError(
        'O arquivo excede o limite de 50 MB do upload direto. Suba no GitHub, Google Drive ou itch.io e cole o link abaixo.'
      );
      return;
    }

    setSelectedFile(file);
  }

  function handleCoverChange(e: ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = e.target.files?.[0] ?? null;
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('A thumbnail precisa ser uma imagem (PNG, JPG ou WebP).');
      return;
    }

    if (file.size > MAX_COVER_BYTES) {
      setError('A thumbnail deve ter no máximo 5 MB.');
      return;
    }

    setCoverRemoved(false);
    setSelectedCover(file);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!handoff) return;

    const cleanExternal = externalUrl.trim();
    if (!selectedFile && !existingFileUrl && !cleanExternal) {
      setError('Envie um arquivo do projeto ou informe um link externo antes de salvar.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      let finalFileUrl = existingFileUrl;
      let finalFormat = existingFormat;

      if (selectedFile) {
        const safeName = selectedFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const storagePath = `${semesterId}/${handoff.thread_id}/week-${handoff.week_number}/${Date.now()}-${safeName}`;

        const { error: uploadError } = await supabase.storage
          .from('project-files')
          .upload(storagePath, selectedFile, {
            cacheControl: '3600',
            upsert: false,
          });

        if (uploadError) throw uploadError;

        const { data: publicUrlData } = supabase.storage
          .from('project-files')
          .getPublicUrl(storagePath);

        finalFileUrl = publicUrlData.publicUrl;
        finalFormat = getFileExtension(selectedFile.name);
      }

      // Atualiza thumbnail do projeto caso tenha sido enviada ou removida
      if (selectedCover) {
        const safeCoverName = selectedCover.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const coverPath = `covers/${semesterId}/${handoff.thread_id}/${Date.now()}-${safeCoverName}`;

        const { error: coverUploadError } = await supabase.storage
          .from('media')
          .upload(coverPath, selectedCover, {
            cacheControl: '3600',
            upsert: false,
          });

        if (coverUploadError) throw coverUploadError;

        const { data: coverUrlData } = supabase.storage
          .from('media')
          .getPublicUrl(coverPath);

        const { error: coverRpcError } = await supabase.rpc('update_thread_cover', {
          p_thread_id: handoff.thread_id,
          p_cover_url: coverUrlData.publicUrl,
        });

        if (coverRpcError) throw coverRpcError;
      } else if (coverRemoved) {
        const { error: coverRpcError } = await supabase.rpc('update_thread_cover', {
          p_thread_id: handoff.thread_id,
          p_cover_url: '',
        });
        if (coverRpcError) throw coverRpcError;
      }

      const { error: updateError } = await supabase
        .from('weekly_handoffs')
        .update({
          project_file_url: finalFileUrl,
          external_url: cleanExternal || null,
          file_format: finalFormat,
          allow_open_project: allowOpenProject,
          passed_to_group_id: passedToGroupId || null,
          notes: notes.trim() || null,
          submitted_at: new Date().toISOString(),
        })
        .eq('id', handoff.id);

      if (updateError) throw updateError;

      await onSaved();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'Erro ao salvar entrega do projeto.'));
    } finally {
      setSubmitting(false);
    }
  }

  const targetGroups = groups.filter((g) => g.id !== handoff.group_id);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <span className="inline-block rounded-full bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-violet-300">
              Semana {handoff.week_number}
            </span>
            <h2 className="mt-1 text-lg font-semibold text-zinc-100">
              Entregar Projeto — {threadTitle}
            </h2>
            <p className="text-xs text-zinc-400">
              Tema da rodada:{' '}
              <strong className="text-zinc-200">{handoff.theme ?? 'Tema oculto'}</strong>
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
          {/* Thumbnail do projeto */}
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-400">
              Thumbnail / Capa do Projeto (opcional — PNG, JPG ou WebP até 5 MB)
            </label>

            {coverPreviewUrl ? (
              <div className="relative overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
                <img
                  src={coverPreviewUrl}
                  alt="Preview da thumbnail"
                  className="h-36 w-full object-cover"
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
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCover(null);
                      setCoverPreviewUrl(null);
                      setCoverRemoved(true);
                    }}
                    className="rounded-lg bg-red-600/90 p-1.5 text-white hover:bg-red-500"
                    title="Remover thumbnail"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 bg-zinc-950/70 px-4 py-4 text-xs text-zinc-400 transition hover:border-violet-500/60 hover:text-zinc-200">
                <ImagePlus className="h-4 w-4 text-violet-400" />
                <span>Clique para escolher uma print ou capa do jogo</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleCoverChange}
                  className="hidden"
                />
              </label>
            )}
          </div>

          {/* Upload de arquivo */}
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-400">
              Arquivo do Projeto (.yyz, .zip, .unitypackage — até 50 MB)
            </label>

            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 bg-zinc-950/70 px-4 py-5 text-center transition hover:border-violet-500/60 hover:bg-zinc-950">
              <Upload className="h-5 w-5 text-violet-400" />
              <div className="text-xs text-zinc-300">
                {selectedFile ? (
                  <span className="font-semibold text-violet-300">
                    {selectedFile.name} (
                    {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB)
                  </span>
                ) : (
                  <span>Clique para selecionar o arquivo exportado da engine</span>
                )}
              </div>
              <span className="text-[11px] text-zinc-500">
                No GameMaker, use <strong>File → Export Project → YYZ</strong> para abrir direto com 1 clique.
              </span>
              <input
                type="file"
                accept=".yyz,.yyp,.zip,.rar,.7z,.unitypackage,.uproject"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            {existingFileUrl && !selectedFile && (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs">
                <div className="flex items-center gap-2 truncate text-zinc-300">
                  <FileArchive className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span className="truncate">
                    Arquivo já enviado {existingFormat ? `(${existingFormat})` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setExistingFileUrl(null);
                    setExistingFormat(null);
                  }}
                  className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-red-300 hover:bg-red-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remover
                </button>
              </div>
            )}
          </div>

          {/* Link externo opcional */}
          <div>
            <label
              htmlFor="handoff-external-url"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-zinc-400"
            >
              <Link2 className="h-3.5 w-3.5" />
              Link Externo (GitHub, Google Drive, itch.io — opcional)
            </label>
            <input
              id="handoff-external-url"
              type="url"
              value={externalUrl}
              onChange={(e) => setExternalUrl(e.target.value)}
              placeholder="https://github.com/... ou https://drive.google.com/..."
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-violet-500"
            />
          </div>

          {/* Grupo que recebe o projeto */}
          <div>
            <label
              htmlFor="handoff-next-group"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-zinc-400"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              Passar projeto para qual grupo?
            </label>
            <select
              id="handoff-next-group"
              value={passedToGroupId}
              onChange={(e) => setPassedToGroupId(e.target.value)}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 outline-none focus:border-violet-500"
            >
              <option value="">— Ainda não definido / Fim da rotação —</option>
              {targetGroups.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name}
                </option>
              ))}
            </select>
          </div>

          {/* Notas para o próximo grupo */}
          <div>
            <label
              htmlFor="handoff-notes"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-400"
            >
              Notas de passagem (o que foi feito, controles, versão da engine)
            </label>
            <textarea
              id="handoff-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Implementamos movimentação e inimigo base no GM 2024.11. Sprites estão na pasta spr_player..."
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-violet-500"
            />
          </div>

          {/* Permissão de abrir projeto na engine */}
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
            <input
              type="checkbox"
              checked={allowOpenProject}
              onChange={(e) => setAllowOpenProject(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-zinc-700 accent-violet-600"
            />
            <div className="space-y-0.5">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-100">
                {allowOpenProject ? (
                  <Unlock className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Lock className="h-3.5 w-3.5 text-amber-400" />
                )}
                Liberar projeto para abrir na engine publicamente
              </span>
              <p className="text-[11px] leading-relaxed text-zinc-400">
                Quando marcado, qualquer pessoa pode clicar para baixar e abrir o projeto na engine. Se desmarcado, apenas seu grupo, o grupo destino e o Admin terão acesso ao arquivo.
              </p>
            </div>
          </label>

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
              Salvar Entrega
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}