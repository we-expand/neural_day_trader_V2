import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { useAuth } from '@/app/contexts/AuthContext';

export interface FavoriteChartSetup {
  timeframe: string;
  indicatorIds: string[];
  indicatorParamsById: Record<string, number[]>;
  indicatorPlacement: Record<string, 'overlay' | 'pane'>;
  indicatorMASettings: Record<string, unknown>;
  showGridOverlay: boolean;
  showSrOverlay: boolean;
  /** Desenhos do usuário por ativo (botão Salvar do gráfico no celular). Opcional: setups antigos não têm. */
  drawingsBySymbol?: Record<string, Array<{ name: string; points: unknown; styles: unknown; extendData: unknown; lock: boolean; visible: boolean }>>;
  savedAt: string;
}

const localStorageKey = (userId: string) => `chart_favorite_setup_${userId}`;

/**
 * Setup favorito do gráfico (indicadores + parâmetros, grade, S/R), salvo pelo
 * usuário via "Salvar configuração atual como favorita" no menu de botão
 * direito. Lido de localStorage de forma SÍNCRONA no mount (chave por
 * user_id) pra poder aplicar o timeframe salvo antes mesmo do primeiro
 * useState do gráfico rodar -- sem isso, restaurar o timeframe via setState
 * assíncrono dispararia um segundo dispose()+init() do chart logo depois do
 * primeiro, derrubando os indicadores que acabaram de ser recriados. O
 * Supabase é a fonte de verdade entre dispositivos; localStorage é só cache
 * de leitura rápida, sempre resincronizado após qualquer load/save bem-sucedido.
 */
export function useFavoriteChartSetup() {
  const { user } = useAuth();
  const [favoriteSetup, setFavoriteSetup] = useState<FavoriteChartSetup | null>(null);
  const [loading, setLoading] = useState(false);
  // true depois que a leitura do Supabase terminou sem erro: o salvamento automático só começa
  // depois disso, pra nunca sobrescrever o que está no servidor com um gráfico ainda vazio.
  const [remoteLoaded, setRemoteLoaded] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;

    try {
      const cached = localStorage.getItem(localStorageKey(user.id));
      if (cached) setFavoriteSetup(JSON.parse(cached));
    } catch (err) {
      console.warn('[useFavoriteChartSetup] ⚠️ Falha ao ler cache local', err);
    }

    (async () => {
      setLoading(true);
      try {
        const { data, error } = await supabase
          .from('chart_favorite_setup')
          .select('config')
          .eq('user_id', user.id)
          .maybeSingle();

        if (!cancelled && !error) setRemoteLoaded(true);
        if (!cancelled && !error && data?.config) {
          const config = data.config as FavoriteChartSetup;
          setFavoriteSetup(config);
          try {
            localStorage.setItem(localStorageKey(user.id), JSON.stringify(config));
          } catch (_) {}
        }
      } catch (err) {
        console.warn('[useFavoriteChartSetup] ⚠️ Falha ao carregar setup favorito do Supabase, usando cache local', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const saveFavoriteSetup = useCallback(
    async (config: Omit<FavoriteChartSetup, 'savedAt'>): Promise<boolean> => {
      if (!user?.id) return false;
      // Mantém os desenhos já salvos quando quem chama não manda os seus (ex.: "Salvar como favorita" do desktop).
      let previousDrawings: FavoriteChartSetup['drawingsBySymbol'];
      try {
        const cached = localStorage.getItem(localStorageKey(user.id));
        previousDrawings = cached ? (JSON.parse(cached) as FavoriteChartSetup).drawingsBySymbol : undefined;
      } catch (_) {}
      const full: FavoriteChartSetup = {
        ...config,
        drawingsBySymbol: config.drawingsBySymbol ?? previousDrawings,
        savedAt: new Date().toISOString(),
      };

      setFavoriteSetup(full); // atualização otimista, mesma linha do useChartPreferences
      try {
        localStorage.setItem(localStorageKey(user.id), JSON.stringify(full));
      } catch (_) {}

      const { error } = await supabase
        .from('chart_favorite_setup')
        .upsert(
          { user_id: user.id, config: full, updated_at: new Date().toISOString() },
          { onConflict: 'user_id' }
        );
      if (error) {
        console.warn('[useFavoriteChartSetup] ⚠️ Falha ao persistir setup favorito (mantendo cache local)', error);
        return false;
      }
      return true;
    },
    [user?.id]
  );

  return { favoriteSetup, saveFavoriteSetup, loading, remoteLoaded };
}

/** Leitura síncrona do cache local, pra inicializar state (ex: timeframe) antes do 1º render. */
export function readCachedFavoriteChartSetup(userId: string | undefined): FavoriteChartSetup | null {
  if (!userId) return null;
  try {
    const cached = localStorage.getItem(localStorageKey(userId));
    return cached ? JSON.parse(cached) : null;
  } catch {
    return null;
  }
}
