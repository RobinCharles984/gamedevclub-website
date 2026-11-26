import { useState, type FormEvent } from 'react';
import { KeyRound, Shield, X, Loader2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

interface AccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'member' | 'admin';
}

export function AccessModal({
  isOpen,
  onClose,
  initialTab = 'member',
}: AccessModalProps) {
  const { loginWithCode, loginAsAdmin } = useAuth();
  const [tab, setTab] = useState<'member' | 'admin'>(initialTab);
  const [code, setCode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (tab === 'member') {
        await loginWithCode(code);
      } else {
        await loginAsAdmin(email, password);
      }
      setCode('');
      setPassword('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao autenticar.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-zinc-100">Acessar GameDevClub</h2>
            <p className="text-xs text-zinc-400">
              Visitantes podem navegar livremente sem entrar.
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

        {/* Alternador de modo */}
        <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl bg-zinc-950 p-1">
          <button
            type="button"
            onClick={() => {
              setTab('member');
              setError(null);
            }}
            className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition ${
              tab === 'member'
                ? 'bg-violet-600 text-white shadow'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <KeyRound className="h-4 w-4" />
            Integrante
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('admin');
              setError(null);
            }}
            className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition ${
              tab === 'admin'
                ? 'bg-violet-600 text-white shadow'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Shield className="h-4 w-4" />
            Admin
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {tab === 'member' ? (
            <div>
              <label
                htmlFor="access-code"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-400"
              >
                Código do Integrante
              </label>
              <input
                id="access-code"
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="Ex: GDC-7X92AB"
                autoFocus
                required
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 font-mono text-sm tracking-widest text-zinc-100 placeholder-zinc-600 outline-none focus:border-violet-500"
              />
              <p className="mt-2 text-xs text-zinc-500">
                Use o código enviado pelo Admin no grupo do WhatsApp. Não precisa criar senha.
              </p>
            </div>
          ) : (
            <>
              <div>
                <label
                  htmlFor="admin-email"
                  className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-400"
                >
                  E-mail Admin
                </label>
                <input
                  id="admin-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@inatel.br"
                  autoFocus
                  required
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-violet-500"
                />
              </div>
              <div>
                <label
                  htmlFor="admin-password"
                  className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-400"
                >
                  Senha
                </label>
                <input
                  id="admin-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-violet-500"
                />
              </div>
            </>
          )}

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {tab === 'member' ? 'Entrar com código' : 'Entrar como Admin'}
          </button>
        </form>
      </div>
    </div>
  );
}