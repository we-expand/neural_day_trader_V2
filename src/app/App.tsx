import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { startMeasuredSpreadsLoader } from '@/app/services/risk/MeasuredSpreadsLoader';
import '@/app/config/figmaErrorHandler'; // 🛡️ Silencia erros do Figma iframe
import { AuthProvider, useAuth } from '@/app/contexts/AuthContext';
import { MarketProvider } from '@/app/contexts/MarketContext';
import { MarketDataProvider } from '@/app/contexts/MarketDataContext'; // 🆕 Provider para MT5 Price Validator
import { ApexTradingProvider } from '@/app/contexts/TradingContext';
import { SimulatorProvider } from '@/app/contexts/SimulatorContext';
import { AssistantProvider } from '@/app/contexts/AssistantContext';
import { VoiceCoordinatorProvider } from '@/app/contexts/VoiceCoordinatorContext';
import { DebugProvider } from '@/app/components/debug/DebugController';
import { useUserProfile } from '@/app/hooks/useUserProfile';
import { useFavicon } from '@/app/hooks/useFavicon'; // 🆕 Hook para logo no browser
import { ErrorBoundary } from '@/app/components/ErrorBoundary';
import { Sidebar } from '@/app/components/Sidebar';
import { Header } from '@/app/components/layout/Header';
import { NeuralEventCenter } from '@/app/components/dashboard/NeuralEventCenter';
import { FedMiniPlayer } from '@/app/components/dashboard/FedMiniPlayer';
import { LiveSpeechPlayer } from '@/app/components/dashboard/LiveSpeechPlayer';
import { Dashboard } from '@/app/components/Dashboard';
import { Funds } from '@/app/components/Funds';
import { Assets } from '@/app/components/Assets';
import { ChartView } from '@/app/components/ChartView';
import { useIsPhone } from '@/app/hooks/useIsPhone';
import { AITrader } from '@/app/components/AITrader';
import { Performance } from '@/app/components/Performance';
import { Settings } from '@/app/components/Settings';
import { LiquidityPrediction } from '@/app/components/innovation/LiquidityPrediction';
import { StrategyDashboard } from '@/app/components/strategy/StrategyDashboard';
import { Partners } from '@/app/components/Partners';
import { PropChallenge } from '@/app/components/PropChallenge';
import { AdminDashboard } from '@/app/components/admin/AdminDashboard';
import { Marketplace } from '@/app/components/Marketplace';
import { UserProfile } from '@/app/components/UserProfile';
import { CompetitiveAnalysis } from '@/app/components/CompetitiveAnalysis';
import { LandingPage } from '@/app/components/landing/LandingPage';
import { AuthOverlay } from '@/app/components/auth/AuthOverlay';
import { PasskeySetupPrompt } from '@/app/components/auth/PasskeySetupPrompt';
import { UserTracker } from '@/app/components/admin/UserTracker';
import { MarketTicker } from '@/app/components/MarketTicker';
// import { LiveTradingTest } from '@/app/components/LiveTradingTest';
import { QuantumAnalysis } from '@/app/components/quantum/QuantumAnalysis';
import { UnifiedDataTester } from '@/app/components/debug/UnifiedDataTester';
import { BinanceDirectComparison } from '@/app/components/debug/BinanceDirectComparison';
import { DebugToolbar } from '@/app/components/debug/DebugToolbar';
import { checkAdminPermissions } from '@/app/config/adminConfig';
import { ComplianceAnalysis } from '@/app/components/ComplianceAnalysis';
import { LaunchStrategy } from '@/app/components/LaunchStrategy';
import { TraderInsights } from '@/app/components/TraderInsights';
import { NexusVoiceAssistant } from '@/app/components/nexus/NexusVoiceAssistant';
import { AITradingEngine } from '@/app/components/AITradingEngine';
import { OperationLogs } from '@/app/components/admin/OperationLogs';
import { JarvisDashboard } from '@/app/components/jarvis/JarvisDashboard';
import { Toaster } from 'sonner';

// 🚀 LAZY LOADING - Componentes pesados carregados sob demanda
const DevLab = React.lazy(() => import('@/app/components/DevLab'));

// 🔥 PROTEÇÃO ADICIONAL: Interceptar erros ANTES do Error Boundary do Figma
if (typeof window !== 'undefined') {
  // 🛡️ CAMADA 1: Suprimir console.error PRIMEIRO (antes de tudo)
  const originalConsoleError = console.error;
  console.error = function(...args: any[]) {
    const msg = args.join(' ');
    const isFigmaError = 
      msg.includes('IframeMessageAbortError') ||
      msg.includes('message port was destroyed') ||
      msg.includes('Message aborted') ||
      msg.includes('figma_app__react_profile') ||
      msg.includes('webpack-artifacts') ||
      msg.includes('setupMessageChannel') ||
      msg.includes('cleanup') ||
      msg.includes('figma.com/webpack');
    
    if (isFigmaError) {
      // NÃO mostrar no console - apenas log silencioso
      return;
    }
    
    originalConsoleError.apply(console, args);
  };

  // 🛡️ CAMADA 2: window.onerror
  const originalErrorHandler = window.onerror;
  window.onerror = function(message, source, lineno, colno, error) {
    const msg = String(message || '');
    const srcMsg = String(source || '');
    const isFigmaError = 
      msg.includes('IframeMessageAbortError') ||
      msg.includes('message port was destroyed') ||
      msg.includes('Message aborted') ||
      msg.includes('figma_app__react_profile') ||
      msg.includes('webpack-artifacts') ||
      msg.includes('setupMessageChannel') ||
      msg.includes('cleanup') ||
      srcMsg.includes('figma.com/webpack') ||
      srcMsg.includes('figma_app__react_profile') ||
      srcMsg.includes('dfe8a2836a993e65.min.js.br') ||
      srcMsg.includes('.min.js.br');
    
    if (isFigmaError) {
      return true; // Prevenir propagação
    }
    
    if (originalErrorHandler) {
      return originalErrorHandler(message, source, lineno, colno, error);
    }
    return false;
  };
  
  // 🛡️ CAMADA 3: unhandled rejections
  const originalRejectionHandler = window.onunhandledrejection;
  window.onunhandledrejection = function(event) {
    const msg = String(event.reason?.message || event.reason || '');
    const isFigmaError = 
      msg.includes('IframeMessageAbortError') ||
      msg.includes('message port was destroyed') ||
      msg.includes('Message aborted') ||
      msg.includes('setupMessageChannel') ||
      msg.includes('cleanup');
    
    if (isFigmaError) {
      event.preventDefault();
      return;
    }
    
    if (originalRejectionHandler) {
      originalRejectionHandler.call(window, event);
    }
  };
}

// 🔥 REBUILD CACHE BUSTER - v3.5.0 - FIX: CACHE PERSISTENTE DO NAVEGADOR
// ✅ SOLUÇÃO DEFINITIVA: Detectar código antigo e FORÇAR reload automático
// ✅ Se detectar hooks antigos (useMarketState, useApexContext), recarregar automaticamente

// 🚨 DETECÇÃO AUTOMÁTICA DE CACHE ANTIGO
if (typeof window !== 'undefined') {
  const CACHE_VERSION = '4.5.0'; // 🆕 Versão atualizada
  const storedVersion = localStorage.getItem('app-cache-version');

  // Se a versão for diferente, limpar TUDO e atualizar versão
  // ✅ SEM window.location.reload() — previne loops de refresh no iframe do Figma
  if (storedVersion !== CACHE_VERSION) {
    console.log('%c═══════════════════════════════════════════════════════', 'color: #ef4444; font-weight: bold');
    console.log('%c🔥 NOVA VERSÃO DETECTADA (v' + CACHE_VERSION + ')! Limpando cache...', 'color: #ef4444; font-size: 16px; font-weight: bold');
    console.log('%c═══════════════════════════════════════════════════════', 'color: #ef4444; font-weight: bold');

    // Limpar localStorage (mas manter credenciais)
    const supabaseSession = localStorage.getItem('sb-wyvdsxtcmizettljxtbg-auth-token');
    const emergencyOffline = localStorage.getItem('neural_emergency_offline');

    localStorage.clear();

    if (supabaseSession) {
      localStorage.setItem('sb-wyvdsxtcmizettljxtbg-auth-token', supabaseSession);
    }
    if (emergencyOffline) {
      localStorage.setItem('neural_emergency_offline', emergencyOffline);
    }

    localStorage.setItem('app-cache-version', CACHE_VERSION);

    // Limpar sessionStorage
    sessionStorage.clear();

    console.log('[APP] ✅ Cache limpo silenciosamente — SEM reload automático para evitar loops no iframe');
  }

  console.log('%c═══════════════════════════════════════════════════════', 'color: #f59e0b; font-weight: bold');
  console.log('%c🔥 NEURAL DAY TRADER PLATFORM v' + CACHE_VERSION, 'color: #06b6d4; font-size: 16px; font-weight: bold');
  console.log('%c═══════════════════════════════════════════════════════', 'color: #f59e0b; font-weight: bold');
  console.log('%c✅ Cache Buster Automático Ativo (sem reload)', 'color: #10b981; font-weight: bold');
  console.log('%c═══════════════════════════════════════════════════════', 'color: #f59e0b; font-weight: bold');
}

type Language = 'en' | 'pt' | 'es';

type View = 'dashboard' | 'wallet' | 'funds' | 'assets' | 'chart' | 'ai-trader' | 'ai-engine' | 'performance' | 'settings' | 'system' | 'ai-voice' | 'dev-lab' | 'innovation' | 'strategy' | 'store' | 'partners' | 'prop-challenge' | 'admin' | 'profile' | 'competitive-analysis' | 'compliance-analysis' | 'launch-strategy' | 'trader-insights' | 'quantum-analysis' | 'social' | 'live-trading-test' | 'operation-logs' | 'jarvis';

const VALID_VIEWS: View[] = ['dashboard', 'wallet', 'funds', 'assets', 'chart', 'ai-trader', 'ai-engine', 'performance', 'settings', 'system', 'ai-voice', 'dev-lab', 'innovation', 'strategy', 'store', 'partners', 'prop-challenge', 'admin', 'profile', 'competitive-analysis', 'compliance-analysis', 'launch-strategy', 'trader-insights', 'quantum-analysis', 'social', 'live-trading-test', 'operation-logs', 'jarvis'];

// PWA instalado (manifest.webmanifest start_url) abre direto em "Posições
// Abertas" (ai-trader) via ?view=, em vez de cair no Dashboard padrão —
// só lido uma vez na montagem, nunca sobrescreve navegação subsequente.
function getInitialViewFromUrl(): View {
  if (typeof window === 'undefined') return 'dashboard';
  const requested = new URLSearchParams(window.location.search).get('view');
  return (VALID_VIEWS as string[]).includes(requested || '') ? (requested as View) : 'dashboard';
}

function AppContent() {
  const isPhone = useIsPhone();
  const [currentView, setCurrentView] = useState<View>(getInitialViewFromUrl);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [showLanding, setShowLanding] = useState(true);
  const [showLogin, setShowLogin] = useState(false);
  // 'closed' | 'mini' | 'full' — 2026-09-16, pedido do Cleber: por padrão o
  // vídeo do Fed fica num mini player dockado (pode só ouvir), e só vai pra
  // tela cheia quando o usuário clica em maximizar. Ver FedMiniPlayer.tsx.
  const [fedVideoMode, setFedVideoMode] = useState<'closed' | 'mini' | 'full'>('closed');
  const [language, setLanguage] = useState<Language>('pt');
  const { user, signOut, loading } = useAuth();
  const { fullName } = useUserProfile();
  
  // 🆕 Configurar logo Trade Hub no browser
  useFavicon();

  // ✅ TITLE: always "Neural Day Trader" — never user's name, never "Trade Hub"
  useEffect(() => {
    startMeasuredSpreadsLoader(); // spread real medido -> custo da boleta/log
  }, []);

  useEffect(() => {
    document.title = 'Neural Day Trader';
  }, []);

  // 🔴 2026-09-16 (pedido direto do Cleber -- "o vídeo tem que rodar
  // automaticamente 30 minutos antes do discurso do Fed", não depender de
  // clique no botão do header): abre o MINI PLAYER dockado sozinho quando
  // faltam <=30min pro horário REAL da coletiva do Fed (confirmado via
  // federalreserve.gov nesta mesma sessão: 2026-09-16 18:30 UTC/14:30 ET --
  // mesmo horário já documentado em llm-active-brain/src/config.ts pro gate
  // de notícias de alto impacto). Não abre em tela cheia automaticamente --
  // pedido do Cleber ("se eu quiser maximizar, eu maximizo, se não posso
  // ficar só ouvindo"). Se o usuário fechar, respeita a decisão pelo resto
  // do dia (não reabre sozinho de novo).
  const FED_PRESS_CONFERENCE_UTC = '2026-09-16T18:30:00Z';
  const FED_AUTO_OPEN_MINUTES_BEFORE = 30;
  const fedDismissKey = `neural_fed_event_dismissed_${FED_PRESS_CONFERENCE_UTC.slice(0, 10)}`;
  useEffect(() => {
    const eventTime = new Date(FED_PRESS_CONFERENCE_UTC).getTime();
    const autoOpenTime = eventTime - FED_AUTO_OPEN_MINUTES_BEFORE * 60_000;

    function checkAutoOpen() {
      const now = Date.now();
      if (now < autoOpenTime || now > eventTime + 90 * 60_000) return; // fora da janela (antes de -30min ou >90min depois do início, já deve ter acabado)
      let dismissed = false;
      try {
        dismissed = localStorage.getItem(fedDismissKey) === 'true';
      } catch {
        // localStorage indisponível (modo privado etc) -- segue sem persistir a decisão
      }
      setFedVideoMode((prev) => (dismissed || prev !== 'closed' ? prev : 'mini'));
    }

    checkAutoOpen();
    const interval = setInterval(checkAutoOpen, 30_000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCloseFedEventCenter = useCallback(() => {
    setFedVideoMode('closed');
    try {
      localStorage.setItem(fedDismissKey, 'true');
    } catch {
      // localStorage indisponível -- só fecha nesta sessão, pode reabrir sozinho no próximo poll
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ✅ STABLE handleViewChange — no currentView in deps (prevents cascade re-renders)
  const handleViewChange = useCallback((newView: View) => {
    setCurrentView(newView);
    setIsMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []); // ← empty deps = stable reference forever

  // Botão "Criar personalizada" na tela de IA — navega pro gráfico já com o
  // construtor de estratégias aberto, em vez de só cair na tela do gráfico.
  const [chartInitialAction, setChartInitialAction] = useState<'open-strategy-builder' | undefined>(undefined);
  const handleCreateCustomStrategy = useCallback(() => {
    setChartInitialAction('open-strategy-builder');
    setCurrentView('chart');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const isAdmin = useMemo(() => checkAdminPermissions(user), [user]);

  // ✅ STABLE handleLogout — ALL hooks MUST be declared before any early return (Rules of Hooks)
  const handleLogout = useCallback(async () => {
    try {
      await signOut();
      setShowLanding(true);
      setShowLogin(false);
    } catch (error) {
      console.error('[APP] Erro ao fazer logout:', error);
    }
  }, [signOut]);

  // 📱 No celular o gráfico ocupa a tela toda: sem cabeçalho, rodapé nem botões flutuantes.
  const immersiveChart = isPhone && currentView === 'chart';

  const renderContent = useMemo(() => {
    if (!currentView) {
      return <Dashboard />;
    }
    
    switch (currentView) {
      case 'dashboard':
        return <Dashboard onNavigate={handleViewChange} />;
      case 'wallet':
      case 'funds':
        return <Funds />;
      case 'assets':
        return <Assets />;
      case 'chart':
        return (
          <ErrorBoundary>
            <ChartView
              initialAction={chartInitialAction}
              onInitialActionConsumed={() => setChartInitialAction(undefined)}
              onOpenMenu={() => setIsMobileMenuOpen(true)}
              onNavigate={handleViewChange}
            />
          </ErrorBoundary>
        );
      case 'ai-trader':
        return (
          <ErrorBoundary>
            <AITrader onNavigate={handleViewChange} onCreateCustomStrategy={handleCreateCustomStrategy} />
          </ErrorBoundary>
        );
      case 'ai-engine':
        return (
          <ErrorBoundary>
            <AITradingEngine />
          </ErrorBoundary>
        );
      case 'performance':
        return <Performance />;
      case 'settings':
      case 'system':
        return <Settings />;
      case 'ai-voice':
        return <NexusVoiceAssistant />;
      case 'innovation':
        return <LiquidityPrediction />;
      case 'strategy':
        return <StrategyDashboard />;
      case 'partners':
        return <Partners />;
      case 'prop-challenge':
        return <PropChallenge />;
      case 'admin':
        return <AdminDashboard onExit={() => setCurrentView('dashboard')} />;
      case 'dev-lab':
        return (
          <React.Suspense fallback={
            <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-slate-900 to-slate-800">
              <div className="text-center">
                <div className="w-16 h-16 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                <p className="text-slate-400 text-sm">Carregando DEV LAB...</p>
              </div>
            </div>
          }>
            <DevLab />
          </React.Suspense>
        );
      case 'store':
        return <Marketplace />;
      case 'profile':
        return <UserProfile />;
      case 'competitive-analysis':
        return <CompetitiveAnalysis />;
      case 'quantum-analysis':
        return <QuantumAnalysis />;
      case 'compliance-analysis':
        return <ComplianceAnalysis />;
      case 'launch-strategy':
        return <LaunchStrategy />;
      case 'trader-insights':
        return <TraderInsights />;
      case 'operation-logs':
        return (
          <ErrorBoundary>
            <OperationLogs />
          </ErrorBoundary>
        );
      case 'jarvis':
        return (
          <ErrorBoundary>
            <JarvisDashboard />
          </ErrorBoundary>
        );
      // case 'live-trading-test':
      //   return <LiveTradingTest />;
      default:
        return <Dashboard />;
    }
  }, [currentView, chartInitialAction, handleCreateCustomStrategy]);

  // ✅ LOADING GUARD — declared AFTER all hooks, BEFORE JSX return
  // Prevents LandingPage from flashing for ~200ms while auth reads sessionStorage
  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-black">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
          <span className="text-slate-500 text-xs tracking-widest uppercase">Autenticando...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-black text-white">
      {!user ? (
        <>
          {showLanding && !showLogin ? (
            <div className="w-full h-screen overflow-y-auto">
              <LandingPage 
                onLoginClick={() => {
                  setShowLanding(false);
                  setShowLogin(true);
                }}
                lang={language}
                setLang={setLanguage}
              />
            </div>
          ) : (
            <div className="flex h-screen overflow-hidden">
              <AuthOverlay
                onAuthenticated={() => {
                  // Sessão real já foi setada pelo listener onAuthStateChange
                  // do AuthContext assim que supabase.auth.signInWithPassword
                  // teve sucesso (auditoria 2026-07-29: chamar mockLogin aqui
                  // sobrescrevia o user.id UUID real por 'mock-user-123',
                  // quebrando a persistência de ai_sessions/ai_trades em prod).
                }}
              />
            </div>
          )}
        </>
      ) : (
        <div className={`flex overflow-hidden ${immersiveChart ? 'h-[100dvh]' : 'h-screen'}`}>

          {/* Convite pra cadastrar biometria (Passkey/WebAuthn) — mostrado
              aqui, com o usuário já autenticado, porque o AuthOverlay é
              desmontado assim que a sessão aparece (ver comentário acima). */}
          <PasskeySetupPrompt />

          {/* Telemetria de sessão (IP/geolocalização/dispositivo/presença) --
              base legal: Termos de Uso aceitos no cadastro. Ver
              supabase/functions/server/index.ts (/telemetry/*) e
              UserIntelligence.tsx / UserDataDashboard.tsx (onde é exibida). */}
          <UserTracker />

          {/* 🔥 BANNER DE ALERTA DE CACHE - DESATIVADO */}
          {/* <CacheWarningBanner /> */}

          <Sidebar
            currentView={currentView}
            onViewChange={handleViewChange}
            isAdmin={isAdmin}
            onLogout={handleLogout}
            isOpenOnMobile={isMobileMenuOpen}
            onCloseMobile={() => setIsMobileMenuOpen(false)}
          />

          <div className="flex-1 flex flex-col overflow-hidden min-w-0">
            {!immersiveChart && (
            <Header
              currentView={currentView}
              isAdmin={isAdmin}
              onLogout={handleLogout}
              user={user}
              onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
            />
            )}

            <LiveSpeechPlayer />

            <main className="flex-1 overflow-auto">
              {renderContent}
            </main>

            {fedVideoMode === 'mini' && (
              <FedMiniPlayer onMaximize={() => setFedVideoMode('full')} onClose={handleCloseFedEventCenter} />
            )}
            {fedVideoMode === 'full' && (
              <NeuralEventCenter
                isOpen
                onClose={handleCloseFedEventCenter}
                onMinimize={() => setFedVideoMode('mini')}
              />
            )}

            {!immersiveChart && (
            <footer className="shrink-0">
              <div className="h-12 border-t border-slate-700/50 flex items-center justify-center">
                <p className="text-xs text-slate-600 text-center w-full">© 2026 Neural Day Trader</p>
              </div>
              
              <MarketTicker />
            </footer>
            )}
          </div>

          {!immersiveChart && <UnifiedDataTester />}
          {/* <BinanceDirectComparison /> */}
          {!immersiveChart && <DebugToolbar />}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <MarketProvider>
          <MarketDataProvider> {/* 🆕 MT5 Price Validator */}
            <ApexTradingProvider>
              <SimulatorProvider>
                <AssistantProvider>
                  <DebugProvider>
                    <VoiceCoordinatorProvider>
                      <AppContent />
                      <Toaster
                        position="top-right"
                        theme="dark"
                        toastOptions={{
                          style: {
                            background: '#18181b',
                            border: '1px solid #3f3f46',
                            color: '#f4f4f5',
                          },
                          className: 'sonner-toast-custom',
                        }}
                      />
                    </VoiceCoordinatorProvider>
                  </DebugProvider>
                </AssistantProvider>
              </SimulatorProvider>
            </ApexTradingProvider>
          </MarketDataProvider>
        </MarketProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}