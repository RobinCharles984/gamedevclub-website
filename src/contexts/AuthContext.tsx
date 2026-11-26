import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { supabase } from '../lib/supabase';
import type { SessionState } from '../types/database';

interface AuthContextValue {
  session: SessionState;
  loading: boolean;
  refreshSession: () => Promise<SessionState>;
  loginWithCode: (code: string) => Promise<void>;
  loginAsAdmin: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const VISITOR_SESSION: SessionState = { role: 'visitor' };

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function parseSessionPayload(data: unknown): SessionState {
  if (!data || typeof data !== 'object') {
    return VISITOR_SESSION;
  }

  const payload = data as Record<string, unknown>;

  if (payload.role === 'admin') {
    return {
      role: 'admin',
      user_id: typeof payload.user_id === 'string' ? payload.user_id : undefined,
    };
  }

  if (payload.role === 'member' && typeof payload.member_id === 'string') {
    return {
      role: 'member',
      member: {
        member_id: payload.member_id,
        member_name: String(payload.member_name ?? ''),
        group_id: String(payload.group_id ?? ''),
        group_name: String(payload.group_name ?? ''),
        accent_color: String(payload.accent_color ?? '#8b5cf6'),
        semester_id: String(payload.semester_id ?? ''),
      },
    };
  }

  return VISITOR_SESSION;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionState>(VISITOR_SESSION);
  const [loading, setLoading] = useState(true);
  const isAuthFlowRunning = useRef(false);

  const refreshSession = useCallback(async (): Promise<SessionState> => {
    const { data: authData } = await supabase.auth.getSession();

    if (!authData.session) {
      setSession(VISITOR_SESSION);
      return VISITOR_SESSION;
    }

    const { data, error } = await supabase.rpc('get_my_session');
    if (error) {
      console.error('Erro ao resolver sessão:', error.message);
      setSession(VISITOR_SESSION);
      return VISITOR_SESSION;
    }

    const parsed = parseSessionPayload(data);
    setSession(parsed);
    return parsed;
  }, []);

  useEffect(() => {
    let active = true;

    refreshSession().finally(() => {
      if (active) setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (isAuthFlowRunning.current) return;

      if (!nextSession) {
        setSession(VISITOR_SESSION);
        return;
      }

      void refreshSession();
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [refreshSession]);

  const loginWithCode = useCallback(async (rawCode: string) => {
    const cleanCode = rawCode.trim().toUpperCase();
    if (!cleanCode) {
      throw new Error('Informe um código de acesso válido.');
    }

    isAuthFlowRunning.current = true;
    try {
      const { data: currentAuth } = await supabase.auth.getSession();

      // Se houver sessão de admin ativa, limpa antes de iniciar sessão anônima
      if (currentAuth.session && !currentAuth.session.user.is_anonymous) {
        await supabase.auth.signOut();
      }

      const { data: afterCheck } = await supabase.auth.getSession();
      if (!afterCheck.session) {
        const { error: anonError } = await supabase.auth.signInAnonymously();
        if (anonError) {
          throw new Error(
            'Não foi possível iniciar a sessão anônima. Verifique se Anonymous Sign-Ins está ativo no Supabase.'
          );
        }
      }

      const { data, error } = await supabase.rpc('claim_member_access', {
        p_access_code: cleanCode,
      });

      if (error) {
        throw new Error(error.message || 'Código inválido ou integrante inativo.');
      }

      setSession(parseSessionPayload(data));
    } finally {
      isAuthFlowRunning.current = false;
    }
  }, []);

  const loginAsAdmin = useCallback(
    async (email: string, password: string) => {
      isAuthFlowRunning.current = true;
      try {
        const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
        });

        if (error) {
        console.error('Erro real do Supabase Auth:', error);
        throw new Error(error.message);
        }

        const resolved = await refreshSession();
        if (resolved.role !== 'admin') {
          await supabase.auth.signOut();
          setSession(VISITOR_SESSION);
          throw new Error('Esta conta não está registrada na tabela de administradores.');
        }
      } finally {
        isAuthFlowRunning.current = false;
      }
    },
    [refreshSession]
  );

  const logout = useCallback(async () => {
    isAuthFlowRunning.current = true;
    try {
      await supabase.auth.signOut();
      setSession(VISITOR_SESSION);
    } finally {
      isAuthFlowRunning.current = false;
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        loading,
        refreshSession,
        loginWithCode,
        loginAsAdmin,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser usado dentro de um AuthProvider');
  }
  return ctx;
}