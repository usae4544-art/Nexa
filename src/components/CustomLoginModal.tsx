import React, { useState } from 'react';
import { loginCustomUser, registerCustomUser, loginWithGoogle, sendLoginOtp, verifyLoginOtp, CustomUser } from '../lib/customAuth';
import { User, KeyRound, Lock, UserPlus, LogIn, AlertCircle, Smartphone, ShieldCheck } from 'lucide-react';

interface CustomLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (user: CustomUser) => void;
}

export const CustomLoginModal: React.FC<CustomLoginModalProps> = ({ isOpen, onClose, onLoginSuccess }) => {
  const [isRegister, setIsRegister] = useState(false);
  const [isOtpMode, setIsOtpMode] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [otpIdentifier, setOtpIdentifier] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpHint, setOtpHint] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      let resUser: CustomUser;
      if (isRegister) {
        resUser = await registerCustomUser(username, password);
      } else {
        resUser = await loginCustomUser(username, password);
      }
      onLoginSuccess(resUser);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await sendLoginOtp(otpIdentifier);
      setOtpSent(true);
      if (res.devOtp) {
        setOtpHint(`Your OTP code: ${res.devOtp}`);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const resUser = await verifyLoginOtp(otpIdentifier, otpCode);
      onLoginSuccess(resUser);
      onClose();
    } catch (err: any) {
      setError(err.message || 'OTP verification failed');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      const resUser = await loginWithGoogle();
      onLoginSuccess(resUser);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Google sign-in failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl animate-fadeIn">
      <div className="w-full max-w-md liquid-glass rounded-3xl p-6 sm:p-7 shadow-[0_24px_60px_rgba(0,0,0,0.7)] relative overflow-hidden border border-white/20">
        {/* Ambient background glows */}
        <div className="absolute -top-24 -right-24 w-64 h-64 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none animate-pulse" />
        <div className="absolute -bottom-24 -left-24 w-64 h-64 bg-cyan-500/15 rounded-full blur-3xl pointer-events-none animate-pulse [animation-delay:1s]" />

        {/* Header Bar */}
        <div className="flex justify-between items-center mb-6 expo-glass-bar p-3.5 rounded-2xl relative z-10 border border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shadow-[0_0_15px_rgba(16,185,129,0.25)]">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white tracking-wide">
                {isRegister ? 'Create Account' : 'SoundLink Login'}
              </h2>
              <p className="text-[11px] text-zinc-400">
                {isRegister ? 'Register new username and password' : 'Sign in with your secure account'}
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="text-zinc-400 hover:text-white p-2 rounded-xl hover:bg-white/10 border border-transparent hover:border-white/10 transition-all cursor-pointer"
            title="Close"
          >
            ✕
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-xs flex items-center gap-2 backdrop-blur-md relative z-10">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        {/* Mode Switcher: Password vs OTP */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-zinc-900/80 border border-white/10 mb-4 relative z-10">
          <button
            type="button"
            onClick={() => { setIsOtpMode(false); setError(''); }}
            className={`py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${!isOtpMode ? 'bg-emerald-500 text-zinc-950 shadow' : 'text-zinc-400 hover:text-white'}`}
          >
            Password
          </button>
          <button
            type="button"
            onClick={() => { setIsOtpMode(true); setIsRegister(false); setError(''); }}
            className={`py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${isOtpMode ? 'bg-emerald-500 text-zinc-950 shadow' : 'text-zinc-400 hover:text-white'}`}
          >
            Login with OTP
          </button>
        </div>

        {isOtpMode ? (
          <form onSubmit={otpSent ? handleVerifyOtp : handleSendOtp} className="space-y-4 relative z-10">
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">Email or Phone Number</label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-500">
                  <Smartphone className="w-4 h-4" />
                </span>
                <input
                  type="text"
                  required
                  disabled={otpSent}
                  value={otpIdentifier}
                  onChange={(e) => setOtpIdentifier(e.target.value)}
                  placeholder="you@example.com or +919876543210"
                  className="w-full pl-10 pr-4 py-2.5 liquid-glass-input rounded-xl text-white text-sm transition-all shadow-inner focus:border-emerald-500/80 disabled:opacity-60"
                />
              </div>
            </div>

            {otpSent && (
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">Enter 6-Digit OTP</label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-500">
                    <ShieldCheck className="w-4 h-4" />
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="123456"
                    className="w-full pl-10 pr-4 py-2.5 liquid-glass-input rounded-xl text-white text-sm tracking-widest font-mono transition-all shadow-inner focus:border-emerald-500/80"
                  />
                </div>
                {otpHint && (
                  <p className="text-[11px] text-emerald-400 mt-1.5 font-medium">{otpHint}</p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 active:scale-[0.98] transition-all text-zinc-950 font-bold text-sm flex items-center justify-center gap-2 shadow-[0_0_25px_rgba(16,185,129,0.35)] disabled:opacity-50 border border-emerald-400/50 cursor-pointer"
            >
              {loading ? (
                <div className="w-5 h-5 border-2 border-zinc-950 border-t-transparent rounded-full animate-spin" />
              ) : otpSent ? (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Verify & Login</span>
                </>
              ) : (
                <>
                  <Smartphone className="w-4 h-4" />
                  <span>Send OTP</span>
                </>
              )}
            </button>

            {otpSent && (
              <button
                type="button"
                onClick={() => { setOtpSent(false); setOtpCode(''); setOtpHint(''); setError(''); }}
                className="w-full text-center text-xs text-zinc-400 hover:text-white transition-colors cursor-pointer"
              >
                Change number/email or resend OTP
              </button>
            )}
          </form>
        ) : (
        <form onSubmit={handleSubmit} className="space-y-4 relative z-10">
          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1.5">Username</label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-500">
                <User className="w-4 h-4" />
              </span>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter your username (e.g. yourname or admin)"
                className="w-full pl-10 pr-4 py-2.5 liquid-glass-input rounded-xl text-white text-sm transition-all shadow-inner focus:border-emerald-500/80"
              />
            </div>
            {(username.trim().toLowerCase() === 'admin' || username.trim().toLowerCase() === 'developer') && (
              <p className="text-[11px] text-amber-400 mt-1.5 font-medium flex items-center gap-1">
                <span>✨</span> Admin / Developer account recognized
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1.5">Password</label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-500">
                <Lock className="w-4 h-4" />
              </span>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-2.5 liquid-glass-input rounded-xl text-white text-sm transition-all shadow-inner focus:border-emerald-500/80"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 active:scale-[0.98] transition-all text-zinc-950 font-bold text-sm flex items-center justify-center gap-2 shadow-[0_0_25px_rgba(16,185,129,0.35)] disabled:opacity-50 border border-emerald-400/50 cursor-pointer"
          >
            {loading ? (
              <div className="w-5 h-5 border-2 border-zinc-950 border-t-transparent rounded-full animate-spin" />
            ) : isRegister ? (
              <>
                <UserPlus className="w-4 h-4" />
                <span>Register & Login</span>
              </>
            ) : (
              <>
                <LogIn className="w-4 h-4" />
                <span>Login</span>
              </>
            )}
          </button>

          <div className="flex items-center my-2">
            <div className="flex-1 border-t border-zinc-800"></div>
            <span className="px-3 text-[10px] text-zinc-500 font-semibold uppercase">Or</span>
            <div className="flex-1 border-t border-zinc-800"></div>
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 active:scale-[0.98] transition-all text-zinc-200 font-semibold text-xs flex items-center justify-center gap-2.5 shadow-md disabled:opacity-50 cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
            </svg>
            <span>Continue with Google</span>
          </button>
        </form>
        )}

        <div className="mt-5 text-center relative z-10">
          <button
            type="button"
            onClick={() => { setIsRegister(!isRegister); setError(''); }}
            className="px-4 py-2 rounded-xl expo-glass-button text-xs text-zinc-300 hover:text-white transition-all cursor-pointer"
          >
            {isRegister ? 'Already have an account? Login here' : "Don't have an account? Register new user"}
          </button>
        </div>
      </div>
    </div>
  );
};
