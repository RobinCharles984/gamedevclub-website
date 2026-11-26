import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { KeyRound, Loader2, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export function JoinPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { loginWithCode } = useAuth();

  const urlCode = searchParams.get('code') ?? '';
  const [code, setCode] = useState(urlCode.toUpperCase());
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>(
    urlCode ? 'loading' : 'idle'
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!urlCode) return;

    let cancelled = false;
    setStatus('loading');
    setError(null);

    loginWithCode(urlCode)
      .then(() => {
        if (cancelled) return;
        setStatus('success');
        setTimeout(() => navigate('/', { replace: true }), 1000);
      })
      .catch((err) => {
        if (cancelled) return;
        setStatus('error');
        setError(err instanceof Error ? err.message : 'Código inválido.');
      });

    return () => {
      cancelled = true;
    };
  }, [urlCode, loginWithCode, navigate]);

  async function handleManualSubmit(e: FormEvent) {
    e.preventDefault();
    setStatus('loading');
    setError(null);

    try {
      await loginWithCode(code);
      setStatus('success');
      setTimeout(() => navigate('/', { replace: true }), 800);
    } catch (err) {
      setStatus('error');
      setError(err instanceof Error ? err.message : 'Código inválido.');
    }
  }

  return (
    <div className="mx-auto flex max-w-md flex-col items-center justify-center py-16">
      <div className="w-full rounded-2xl border border-zinc-800 bg-zinc-900 p-6">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-600/20 text-violet-400">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-zinc-100">
              Entrada no GameDevClub
            </h1>
            <p className="text-xs text-zinc-400">
              Vincule seu navegador ao seu grupo
            </p>
          </div>
        </div>

        {status === 'loading' && (
          <div className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-sm text-zinc-300">
            <Loader2 className="h-5 w-5 animate-spin text-violet-400" />
            Validando código de acesso...
          </div>
        )}

        {status === 'success' && (
          <div className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300">
            <CheckCircle2 className="h-5 w-5" />
            Acesso confirmado! Redirecionando...
          </div>
        )}

        {(status === 'idle' || status === 'error') && (
          <form onSubmit={handleManualSubmit} className="space-y-4">
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="GDC-XXXXXX"
              required
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 font-mono text-sm tracking-widest text-zinc-100 outline-none focus:border-violet-500"
            />

            {error && (
              <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-300">
                {error}
              </p>
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-violet-600 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500"
            >
              Validar código
            </button>
          </form>
        )}
      </div>
    </div>
  );
}