import { useAuth } from '../contexts/AuthContext';

export function RecreationPage() {
  const { session } = useAuth();

  if (session.role === 'visitor') {
    return (
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-8 text-center">
        <h1 className="text-lg font-semibold text-zinc-100">
          Área exclusiva para integrantes
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          Clique em <strong>Entrar</strong> no topo e informe o código do seu grupo para trocar projetos e conversar no chat.
        </p>
      </div>
    );
  }

  return (
    <section className="space-y-2">
      <h1 className="text-2xl font-bold tracking-tight">Recreação & Trocas</h1>
      <p className="text-sm text-zinc-400">
        Aba de Recreação — será implementada na Fase 7.
      </p>
    </section>
  );
}