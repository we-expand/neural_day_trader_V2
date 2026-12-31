/**
 * 🔌 MODAL DE CONFIGURAÇÃO DO METATRADER 5
 *
 * Duas seções, separadas de propósito:
 *  1. CHAVE METAAPI — guardada no servidor (criptografada, tabela broker_credentials).
 *     Uma vez salva, fica salva: o usuário não cola de novo. Trocar é opcional.
 *     O navegador nunca recebe o token de volta; o status só diz se existe.
 *  2. CONEXÃO — login, servidor e senha da conta MT5 para subir a conexão agora.
 *
 * Este componente é só a casca visual e o estado de edição. Conectar e salvar
 * a chave são feitos pelo AITrader (onConnect / onSaveKey), que é quem tem o
 * estado de mercado e de portfólio.
 */

import { useEffect, useState, type CSSProperties } from 'react';
import { AnimatePresence, motion, type Variants } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Loader2,
  Lock,
  Plug,
  Server,
  User,
  X,
} from 'lucide-react';
import type { BrokerCredentialsStatus } from '@/app/services/BrokerClient';

const TOKEN_PREFIX = 'eyJ';
const TOKEN_MIN_LENGTH = 100;
const TOKEN_EXPECTED_LENGTH = 500;

const isValidToken = (token: string) => {
  const value = token.trim();
  return value.startsWith(TOKEN_PREFIX) && value.length >= TOKEN_MIN_LENGTH;
};

const isValidAccountId = (accountId: string) => {
  const value = accountId.trim();
  return value.length >= 30 && value.includes('-');
};

const maskAccountId = (accountId?: string) =>
  accountId ? `${accountId.slice(0, 8)}…${accountId.slice(-4)}` : '—';

const formatSavedAt = (iso?: string) => {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const containerVariants: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.07, delayChildren: 0.1 } },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 320, damping: 28 } },
};

const INPUT_CLASS =
  'w-full rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-sm text-white ' +
  'placeholder:text-slate-500 outline-none transition-all duration-200 ' +
  'focus:border-sky-400/60 focus:bg-black/40 focus:ring-4 focus:ring-sky-400/10';

const LABEL_CLASS = 'mb-1.5 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-400';

interface MT5ConnectionModalProps {
  onClose: () => void;
  connected: boolean;
  connecting: boolean;
  connectionError: string;
  savedKey: BrokerCredentialsStatus | null;
  mt5Login: string;
  onMt5LoginChange: (value: string) => void;
  mt5Server: string;
  onMt5ServerChange: (value: string) => void;
  mt5Password: string;
  onMt5PasswordChange: (value: string) => void;
  onSaveKey: (token: string, accountId: string) => Promise<void>;
  onConnect: () => void;
  onDisconnect: () => void;
}

export function MT5ConnectionModal({
  onClose,
  connected,
  connecting,
  connectionError,
  savedKey,
  mt5Login,
  onMt5LoginChange,
  mt5Server,
  onMt5ServerChange,
  mt5Password,
  onMt5PasswordChange,
  onSaveKey,
  onConnect,
  onDisconnect,
}: MT5ConnectionModalProps) {
  const hasKey = !!savedKey?.configured;

  const [editingKey, setEditingKey] = useState(!hasKey);
  const [draftToken, setDraftToken] = useState('');
  const [draftAccountId, setDraftAccountId] = useState(savedKey?.accountId ?? '');
  const [showToken, setShowToken] = useState(false);
  const [savingKey, setSavingKey] = useState(false);
  const [keyError, setKeyError] = useState('');

  // Sem chave no servidor → o editor abre sozinho. Com chave → fecha e mostra o resumo.
  useEffect(() => {
    setEditingKey(!hasKey);
  }, [hasKey]);

  // Preenche o Account ID quando o status chega depois de abrir o modal.
  useEffect(() => {
    if (savedKey?.accountId) setDraftAccountId((current) => current || savedKey.accountId || '');
  }, [savedKey?.accountId]);

  // Esc fecha (exceto enquanto conecta).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !connecting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [connecting, onClose]);

  const tokenLength = draftToken.trim().length;
  const tokenProgress = Math.min(100, (tokenLength / TOKEN_EXPECTED_LENGTH) * 100);
  const tokenOk = isValidToken(draftToken);
  const accountOk = isValidAccountId(draftAccountId);
  const canSaveKey = tokenOk && accountOk && !savingKey;

  const missingFields: string[] = [];
  if (!mt5Login.trim()) missingFields.push('login');
  if (!mt5Server.trim()) missingFields.push('servidor');
  if (!mt5Password.trim()) missingFields.push('senha');

  const canConnect = !connecting && hasKey && missingFields.length === 0;
  const connectHint = connected
    ? ''
    : connecting
      ? 'Isso leva alguns segundos.'
      : !hasKey
        ? 'Salve a chave MetaAPI primeiro.'
        : missingFields.length > 0
          ? `Falta preencher: ${missingFields.join(', ')}.`
          : '';

  const startEditingKey = () => {
    setKeyError('');
    setDraftAccountId(savedKey?.accountId ?? draftAccountId);
    setEditingKey(true);
  };

  const cancelEditingKey = () => {
    setKeyError('');
    setDraftToken('');
    setShowToken(false);
    setEditingKey(false);
  };

  const handleSaveKey = async () => {
    setKeyError('');
    if (!tokenOk) {
      setKeyError(`Token inválido: precisa começar com "${TOKEN_PREFIX}" e ter pelo menos ${TOKEN_MIN_LENGTH} caracteres.`);
      return;
    }
    if (!accountOk) {
      setKeyError('Account ID inválido: use o ID (UUID) da conta no painel MetaAPI, não o login MT5.');
      return;
    }

    setSavingKey(true);
    try {
      await onSaveKey(draftToken.trim(), draftAccountId.trim());
      setDraftToken('');
      setShowToken(false);
      setEditingKey(false);
    } catch (error: any) {
      setKeyError(error?.message || 'Não foi possível salvar a chave. Tente de novo.');
    } finally {
      setSavingKey(false);
    }
  };

  const statusChip = connected
    ? { label: 'Conectado', dot: 'bg-emerald-400', chip: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' }
    : connecting
      ? { label: 'Conectando…', dot: 'bg-sky-400', chip: 'border-sky-500/30 bg-sky-500/10 text-sky-300' }
      : hasKey
        ? { label: 'Chave salva', dot: 'bg-violet-400', chip: 'border-violet-500/30 bg-violet-500/10 text-violet-300' }
        : { label: 'Sem chave', dot: 'bg-amber-400', chip: 'border-amber-500/30 bg-amber-500/10 text-amber-300' };

  return (
    <motion.div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 p-3 backdrop-blur-md"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      onClick={() => {
        if (!connecting) onClose();
      }}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mt5-modal-title"
        onClick={(event) => event.stopPropagation()}
        initial={{ opacity: 0, y: 28, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.97 }}
        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
        className="relative flex max-h-[92vh] w-full max-w-[560px] flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#0c1119]/95 shadow-[0_40px_120px_-30px_rgba(56,189,248,0.28)] backdrop-blur-xl"
      >
        {/* Faixa de luz animada no topo */}
        <motion.div
          className="h-px w-full shrink-0"
          style={{
            background: 'linear-gradient(90deg, transparent, #38bdf8, #8b5cf6, #10b981, transparent)',
            backgroundSize: '200% 100%',
          }}
          animate={{ backgroundPosition: ['0% 0%', '200% 0%'] }}
          transition={{ repeat: Infinity, duration: 4, ease: 'linear' }}
        />

        {/* Cabeçalho */}
        <div className="flex shrink-0 items-center justify-between gap-4 px-6 pb-4 pt-5">
          <div className="flex items-center gap-4">
            <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-2xl">
              <motion.div
                className="absolute -inset-[60%]"
                style={{
                  background:
                    'conic-gradient(from 0deg, #38bdf8, #8b5cf6, #10b981, #38bdf8)',
                  opacity: 0.85,
                }}
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 7, ease: 'linear' }}
              />
              <div className="absolute inset-[1.5px] grid place-items-center rounded-[14px] bg-[#0f141d]">
                <Plug className="h-5 w-5 text-sky-300" />
              </div>
            </div>
            <div>
              <h2 id="mt5-modal-title" className="text-lg font-semibold tracking-tight text-white">
                MetaTrader 5
              </h2>
              <p className="text-xs text-slate-400">Conta via MetaAPI · corretora Infinox</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <motion.span
              key={statusChip.label}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold ${statusChip.chip}`}
            >
              <span className="relative flex h-2 w-2">
                <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${statusChip.dot}`} />
                <span className={`relative inline-flex h-2 w-2 rounded-full ${statusChip.dot}`} />
              </span>
              {statusChip.label}
            </motion.span>
            <button
              type="button"
              onClick={onClose}
              disabled={connecting}
              aria-label="Fechar"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/5 hover:text-white disabled:opacity-40"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Corpo */}
        <motion.div
          className="flex-1 space-y-4 overflow-y-auto px-6 pb-6"
          variants={containerVariants}
          initial="hidden"
          animate="show"
        >
          {/* ─── Seção 1: Chave MetaAPI ─── */}
          <motion.section variants={itemVariants} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`grid h-10 w-10 place-items-center rounded-xl ${
                    hasKey ? 'bg-violet-500/15 text-violet-300' : 'bg-amber-500/15 text-amber-300'
                  }`}
                >
                  <KeyRound className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white">Chave MetaAPI</h3>
                  <p className="text-xs text-slate-400">
                    {hasKey
                      ? 'Salva no servidor, criptografada. Não precisa colar de novo.'
                      : 'Cole uma vez. Depois ela fica salva.'}
                  </p>
                </div>
              </div>

              {hasKey && !editingKey && (
                <button
                  type="button"
                  onClick={startEditingKey}
                  className="shrink-0 rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-violet-400/40 hover:bg-violet-500/10 hover:text-violet-200"
                >
                  Trocar chave
                </button>
              )}
            </div>

            {/* Resumo da chave salva */}
            <AnimatePresence initial={false}>
              {hasKey && !editingKey && (
                <motion.div
                  key="summary"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.25 }}
                  className="overflow-hidden"
                >
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <div className="rounded-xl border border-white/5 bg-black/25 px-3 py-2.5">
                      <p className="text-[10px] uppercase tracking-wider text-slate-500">Account ID</p>
                      <p className="mt-0.5 font-mono text-xs text-slate-200">{maskAccountId(savedKey?.accountId)}</p>
                    </div>
                    <div className="rounded-xl border border-white/5 bg-black/25 px-3 py-2.5">
                      <p className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-slate-500">
                        <Clock className="h-3 w-3" /> Salva em
                      </p>
                      <p className="mt-0.5 text-xs text-slate-200">{formatSavedAt(savedKey?.updatedAt) ?? '—'}</p>
                    </div>
                  </div>
                  <p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500">
                    <Lock className="h-3 w-3" /> O token não volta para o navegador. Só o servidor usa.
                  </p>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Editor da chave */}
            <AnimatePresence initial={false}>
              {editingKey && (
                <motion.div
                  key="editor"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <div className="mt-4 space-y-3">
                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <label htmlFor="mt5-token" className={LABEL_CLASS}>
                          Token JWT
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowToken((value) => !value)}
                          className="flex items-center gap-1 text-[11px] text-slate-400 transition hover:text-slate-200"
                        >
                          {showToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          {showToken ? 'Ocultar' : 'Mostrar'}
                        </button>
                      </div>
                      <textarea
                        id="mt5-token"
                        value={draftToken}
                        onChange={(event) => setDraftToken(event.target.value)}
                        placeholder={`${TOKEN_PREFIX}…`}
                        rows={2}
                        spellCheck={false}
                        autoComplete="off"
                        style={{ WebkitTextSecurity: showToken ? 'none' : 'disc' } as CSSProperties}
                        className={`${INPUT_CLASS} resize-none font-mono text-xs`}
                      />
                      <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/5">
                        <motion.div
                          className={`h-full rounded-full ${tokenOk ? 'bg-emerald-400' : 'bg-sky-400/70'}`}
                          animate={{ width: `${tokenProgress}%` }}
                          transition={{ type: 'spring', stiffness: 200, damping: 30 }}
                        />
                      </div>
                      <p className={`mt-1 text-[11px] ${tokenOk ? 'text-emerald-400' : 'text-slate-500'}`}>
                        {tokenLength === 0
                          ? `Token de ~${TOKEN_EXPECTED_LENGTH} caracteres, começa com "${TOKEN_PREFIX}".`
                          : tokenOk
                            ? `Token válido (${tokenLength} caracteres).`
                            : `${tokenLength} caracteres — ainda incompleto.`}
                      </p>
                    </div>

                    <div>
                      <label htmlFor="mt5-account-id" className={LABEL_CLASS}>
                        Account ID (MetaAPI)
                      </label>
                      <input
                        id="mt5-account-id"
                        type="text"
                        value={draftAccountId}
                        onChange={(event) => setDraftAccountId(event.target.value)}
                        placeholder="bb99f865-96fb-4573-98a7-1f32895f84f7"
                        spellCheck={false}
                        autoComplete="off"
                        className={`${INPUT_CLASS} font-mono text-xs ${
                          draftAccountId && !accountOk ? 'border-red-500/50 focus:border-red-400' : ''
                        }`}
                      />
                      <p className="mt-1 text-[11px] text-slate-500">
                        É o ID da conta no painel MetaAPI — não o login MT5.
                      </p>
                    </div>

                    <p className="flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-[11px] text-amber-200/90">
                      <Info className="mt-px h-3.5 w-3.5 shrink-0" />
                      Salvar uma chave pausa a IA que estiver rodando.
                    </p>

                    <AnimatePresence>
                      {keyError && (
                        <motion.p
                          key={keyError}
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0, x: [0, -6, 6, -4, 4, 0] }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.4 }}
                          className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300"
                        >
                          <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" />
                          {keyError}
                        </motion.p>
                      )}
                    </AnimatePresence>

                    <div className="flex justify-end gap-2 pt-1">
                      {hasKey && (
                        <button
                          type="button"
                          onClick={cancelEditingKey}
                          disabled={savingKey}
                          className="rounded-lg px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-white/5 disabled:opacity-40"
                        >
                          Cancelar
                        </button>
                      )}
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        onClick={handleSaveKey}
                        disabled={!canSaveKey}
                        className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-sky-500 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-violet-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {savingKey ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Salvando…
                          </>
                        ) : (
                          <>
                            <Lock className="h-3.5 w-3.5" /> Salvar chave
                          </>
                        )}
                      </motion.button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.section>

          {/* ─── Seção 2: Conexão ─── */}
          <motion.section variants={itemVariants} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <div className="mb-4 flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-sky-500/15 text-sky-300">
                <Server className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Conta MT5</h3>
                <p className="text-xs text-slate-400">Login e servidor da sua conta de negociação</p>
              </div>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              {connected ? (
                <motion.div
                  key="connected"
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  className="flex items-center gap-4 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4"
                >
                  <motion.div
                    initial={{ scale: 0, rotate: -90 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: 'spring', stiffness: 400, damping: 15, delay: 0.1 }}
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-emerald-500 text-black shadow-lg shadow-emerald-500/30"
                  >
                    <CheckCircle2 className="h-6 w-6" />
                  </motion.div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-emerald-300">Conta MT5 conectada</p>
                    <p className="truncate text-xs text-slate-400">
                      Login <span className="font-mono text-slate-200">{mt5Login || savedKey?.mt5Login || '—'}</span>
                      {' · '}
                      {mt5Server || savedKey?.mt5Server || '—'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onDisconnect}
                    className="shrink-0 rounded-lg border border-red-500/30 px-3 py-1.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/10"
                  >
                    Desconectar
                  </button>
                </motion.div>
              ) : (
                <motion.div
                  key="form"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="space-y-3"
                >
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="mt5-login" className={LABEL_CLASS}>
                        <User className="h-3 w-3" /> Login
                      </label>
                      <input
                        id="mt5-login"
                        type="text"
                        inputMode="numeric"
                        value={mt5Login}
                        onChange={(event) => onMt5LoginChange(event.target.value)}
                        placeholder="ex: 87026945"
                        disabled={connecting}
                        className={`${INPUT_CLASS} font-mono disabled:opacity-50`}
                      />
                    </div>
                    <div>
                      <label htmlFor="mt5-password" className={LABEL_CLASS}>
                        <Lock className="h-3 w-3" /> Senha
                      </label>
                      <input
                        id="mt5-password"
                        type="password"
                        value={mt5Password}
                        onChange={(event) => onMt5PasswordChange(event.target.value)}
                        placeholder="••••••••"
                        autoComplete="off"
                        disabled={connecting}
                        className={`${INPUT_CLASS} disabled:opacity-50`}
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="mt5-server" className={LABEL_CLASS}>
                      <Server className="h-3 w-3" /> Servidor do broker
                    </label>
                    <input
                      id="mt5-server"
                      type="text"
                      value={mt5Server}
                      onChange={(event) => onMt5ServerChange(event.target.value)}
                      placeholder="ex: InfinoxLimited-MT5Live"
                      disabled={connecting}
                      className={`${INPUT_CLASS} disabled:opacity-50`}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">A senha vale só para esta conexão. Não é guardada.</p>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.section>

          {/* Erro de conexão */}
          <AnimatePresence>
            {connectionError && (
              <motion.div
                key={connectionError}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0, x: [0, -8, 8, -5, 5, 0] }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.45 }}
                className="flex items-start gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 p-4"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <p className="whitespace-pre-line text-xs leading-relaxed text-red-200">{connectionError}</p>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* Rodapé */}
        <div className="relative flex shrink-0 items-center justify-between gap-3 border-t border-white/10 bg-black/20 px-6 py-4">
          {connecting && (
            <div className="absolute inset-x-0 top-0 h-0.5 overflow-hidden">
              <motion.div
                className="h-full w-1/3 bg-gradient-to-r from-transparent via-sky-400 to-transparent"
                animate={{ x: ['-100%', '300%'] }}
                transition={{ repeat: Infinity, duration: 1.4, ease: 'easeInOut' }}
              />
            </div>
          )}

          <p className="min-h-[1rem] text-xs text-slate-500">{connectHint}</p>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={connecting}
              className="rounded-xl px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-white/5 disabled:opacity-40"
            >
              Fechar
            </button>
            {!connected && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={onConnect}
                disabled={!canConnect}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-500/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:from-slate-700 disabled:to-slate-700 disabled:text-slate-400 disabled:shadow-none"
              >
                {connecting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Conectando…
                  </>
                ) : (
                  <>
                    <Plug className="h-4 w-4" /> Conectar ao MT5
                  </>
                )}
              </motion.button>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

export default MT5ConnectionModal;
