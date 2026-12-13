import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { audioEngine } from '../utils/audioEngine';

// SHA-256 digest of the configured administrator password
const ADMIN_PASSWORD_SHA256 =
  '85319ad0ad161edefb24f0d9f80807640a570625f373cbe13e2cec8201e67186';
const SESSION_UNLOCK_KEY = 'cuaderno_admin_unlocked_session_v1';
const PERSIST_UNLOCK_KEY = 'cuaderno_admin_unlocked_persist_v1';

// Pure-JS SHA-256 fallback so verification works offline even on older Android 8.1 WebViews
function sha256PureJs(asciiOrUtf8: string): string {
  const bytes = new TextEncoder().encode(asciiOrUtf8);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const W = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      W[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H)
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

async function verifyAdminPassword(candidate: string): Promise<boolean> {
  if (!candidate) return false;
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle?.digest) {
      const encoded = new TextEncoder().encode(candidate);
      const digest = await crypto.subtle.digest('SHA-256', encoded);
      const hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      return hex === ADMIN_PASSWORD_SHA256;
    }
  } catch {
    // fallback below
  }
  return sha256PureJs(candidate) === ADMIN_PASSWORD_SHA256;
}

function readInitialUnlocked(): boolean {
  try {
    if (window.sessionStorage.getItem(SESSION_UNLOCK_KEY) === ADMIN_PASSWORD_SHA256) return true;
    if (window.localStorage.getItem(PERSIST_UNLOCK_KEY) === ADMIN_PASSWORD_SHA256) return true;
  } catch {
    // ignore storage errors
  }
  return false;
}

export const AdminAccessGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [unlocked, setUnlocked] = useState<boolean>(readInitialUnlocked);
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [rememberDevice, setRememberDevice] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [shake, setShake] = useState<boolean>(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!unlocked) {
      const id = window.setTimeout(() => inputRef.current?.focus(), 80);
      return () => window.clearTimeout(id);
    }
  }, [unlocked]);

  const handleUnlock = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const ok = await verifyAdminPassword(password);
      if (ok) {
        try {
          window.sessionStorage.setItem(SESSION_UNLOCK_KEY, ADMIN_PASSWORD_SHA256);
          if (rememberDevice) {
            window.localStorage.setItem(PERSIST_UNLOCK_KEY, ADMIN_PASSWORD_SHA256);
          } else {
            window.localStorage.removeItem(PERSIST_UNLOCK_KEY);
          }
        } catch {
          // ignore storage errors
        }
        audioEngine.playSaveChime();
        setPassword('');
        setErrorMsg('');
        setUnlocked(true);
      } else {
        setErrorMsg('Contraseña de administrador incorrecta');
        setShake(true);
        window.setTimeout(() => setShake(false), 380);
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    },
    [password, rememberDevice]
  );

  const handleManualLock = useCallback(() => {
    try {
      window.sessionStorage.removeItem(SESSION_UNLOCK_KEY);
      window.localStorage.removeItem(PERSIST_UNLOCK_KEY);
    } catch {
      // ignore
    }
    audioEngine.playToggleChime(false);
    setPassword('');
    setErrorMsg('');
    setUnlocked(false);
  }, []);

  if (unlocked) {
    return (
      <>
        {children}
        <button
          type="button"
          onClick={handleManualLock}
          title="Bloquear estudio (requiere contraseña de administrador)"
          aria-label="Bloquear estudio"
          className="fixed bottom-3 left-3 z-[70] inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full bg-[#241208]/72 hover:bg-[#3a1d0d]/92 border border-[#e3b564]/50 text-[#f8dfab] text-[11px] font-bold shadow-lg backdrop-blur-md cursor-pointer transition-all opacity-65 hover:opacity-100"
        >
          <Lock className="w-3.5 h-3.5 text-[#f4c65a]" />
          <span className="hidden sm:inline">Bloquear</span>
        </button>
      </>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4 overflow-y-auto"
      style={{
        background:
          'radial-gradient(circle at 50% 28%, #3c1e0e 0%, #211007 52%, #120904 100%)',
      }}
    >
      <div
        className={`relative w-full max-w-sm rounded-3xl border-2 border-[#e8bc66]/70 bg-[#251208]/95 p-6 sm:p-7 shadow-[0_24px_64px_rgba(0,0,0,0.75)] backdrop-blur-md transition-transform ${
          shake ? 'translate-x-1.5' : ''
        }`}
      >
        {/* Golden Victorian crest */}
        <div className="flex flex-col items-center text-center mb-5">
          <div className="w-14 h-14 rounded-full bg-gradient-to-b from-[#ffe685] via-[#df9e21] to-[#9c610d] border-2 border-[#fff3c2] shadow-[0_0_24px_rgba(247,204,96,0.45)] flex items-center justify-center mb-3">
            <ShieldCheck className="w-7 h-7 text-[#341604]" />
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-wide text-[#ffebc0]">
            Cuaderno del Artista
          </h1>
          <p className="text-xs font-semibold text-[#d9b882] mt-1">
            Acceso privado de administrador
          </p>
        </div>

        <form onSubmit={handleUnlock} className="space-y-4">
          <div>
            <label
              htmlFor="admin-password-input"
              className="block text-[11.5px] font-bold text-[#f2d6a0] mb-1.5"
            >
              Contraseña de administrador
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-[#d8ab5b] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={inputRef}
                id="admin-password-input"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                autoComplete="current-password"
                placeholder="Introduce la contraseña"
                className="w-full h-11 pl-10 pr-10 rounded-xl bg-black/45 border border-[#d6a352]/55 focus:border-[#ffe082] text-sm font-semibold text-[#fff3d6] placeholder:text-[#a8895b] outline-none transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg text-[#e0ba77] hover:text-white flex items-center justify-center cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#dec08c] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberDevice}
              onChange={(e) => setRememberDevice(e.target.checked)}
              className="w-4 h-4 rounded accent-[#eab645] cursor-pointer"
            />
            <span>Recordar acceso en este dispositivo</span>
          </label>

          {errorMsg && (
            <p className="text-xs font-bold text-[#ff9aa4] bg-[#59141d]/70 border border-[#ff7c8a]/45 rounded-xl px-3 py-2 text-center">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            className="w-full h-11 rounded-xl bg-gradient-to-b from-[#ffe478] via-[#eab12a] to-[#c47e0e] hover:brightness-105 active:scale-[0.99] border border-[#fff2bd] text-[#351604] font-extrabold text-sm shadow-[0_8px_24px_rgba(220,148,16,0.38)] cursor-pointer transition-all"
          >
            Entrar al Cuaderno
          </button>
        </form>
      </div>
    </div>
  );
};
