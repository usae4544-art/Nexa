import React, { useState } from 'react';
import { usePWAInstall } from './usePWAInstall';
import { Download, Smartphone, Share2, Check, Copy, ExternalLink, Sparkles, X, Send } from 'lucide-react';

export const TELEGRAM_CHANNEL_URL = 'https://t.me/+a6ncBbOyHKMwMjll';
export const INSTAGRAM_PROFILE_URL = 'https://www.instagram.com/shivansh10120?srtk=Ymt6MWF3Y3J0Mm1x';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showModal, setShowModal] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const appUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://shivansh-10120.ai.studio';

  const handleInstallClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowModal(true);
    }
  };

  const handleCopyAppUrl = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {}
  };

  const handleShareApp = async () => {
    if (typeof navigator !== 'undefined' && 'share' in navigator) {
      try {
        await navigator.share({
          title: 'SoundLink - Acoustic Media & Messenger APK',
          text: 'Install SoundLink App / APK to transmit photos, videos, audio & secret emojis over sound waves!',
          url: appUrl,
        });
        return;
      } catch {}
    }
    handleCopyAppUrl();
  };

  return (
    <>
      <button
        onClick={handleInstallClick}
        title="Install SoundLink App / Get Android APK"
        className="relative overflow-hidden flex items-center gap-1.5 bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-400 hover:from-emerald-400 hover:to-cyan-300 text-zinc-950 px-3 py-1.5 rounded-xl text-xs font-extrabold shadow-[0_0_20px_rgba(16,185,129,0.35)] transition-all transform hover:scale-105 active:scale-95 cursor-pointer shrink-0"
      >
        <div className="absolute inset-0 w-1/2 h-full bg-gradient-to-r from-transparent via-white/40 to-transparent pointer-events-none animate-shimmer-sweep" />
        <Download className="w-3.5 h-3.5 stroke-[2.5]" />
        <span>{isInstalled ? 'APK / App Hub' : 'Get APK / Install'}</span>
      </button>

      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in duration-200"
          onClick={() => setShowModal(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-zinc-950 border border-emerald-500/40 p-5 sm:p-6 shadow-[0_0_50px_rgba(16,185,129,0.25)] text-zinc-100 relative overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-400 via-cyan-400 to-amber-400" />

            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-400">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white flex items-center gap-1.5">
                    <span>SoundLink Android APK & App</span>
                    <Sparkles className="w-4 h-4 text-amber-400" />
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    Install full-screen native app on Android, iOS & Desktop
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white border border-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-zinc-300">
              {isInstallable && (
                <button
                  onClick={async () => {
                    await install();
                    setShowModal(false);
                  }}
                  className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-zinc-950 font-extrabold flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>One-Tap Install App Now</span>
                </button>
              )}

              <div className="p-3.5 rounded-2xl bg-zinc-900/90 border border-zinc-800 space-y-2">
                <div className="font-bold text-emerald-300 flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4" />
                  <span>{isIOS ? 'Install on iPhone / iPad:' : 'Install Android APK / Full-Screen App:'}</span>
                </div>
                {isIOS ? (
                  <ol className="list-decimal list-inside space-y-1 text-zinc-300 text-[11px]">
                    <li>Tap the <strong>Share</strong> button in Safari toolbar.</li>
                    <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                  </ol>
                ) : (
                  <ol className="list-decimal list-inside space-y-1 text-zinc-300 text-[11px]">
                    <li>Tap the browser menu <strong>(⋮)</strong> in Chrome / Edge on your phone.</li>
                    <li>Select <strong>Install App</strong> or <strong>Add to Home screen</strong> to install the full-screen WebAPK.</li>
                    <li>Or join our official Telegram channel below for direct APK updates!</li>
                  </ol>
                )}
              </div>

              {/* Official Telegram & Instagram Direct Links */}
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <a
                  href={TELEGRAM_CHANNEL_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2.5 px-3 rounded-2xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300 font-bold flex items-center justify-center gap-1.5 transition-all active:scale-95"
                >
                  <Send className="w-3.5 h-3.5 text-sky-400" />
                  <span>Telegram APK Hub</span>
                  <ExternalLink className="w-3 h-3 opacity-70" />
                </a>
                <a
                  href={INSTAGRAM_PROFILE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2.5 px-3 rounded-2xl bg-pink-500/15 hover:bg-pink-500/25 border border-pink-500/40 text-pink-300 font-bold flex items-center justify-center gap-1.5 transition-all active:scale-95"
                >
                  <Sparkles className="w-3.5 h-3.5 text-pink-400" />
                  <span>@shivansh10120</span>
                  <ExternalLink className="w-3 h-3 opacity-70" />
                </a>
              </div>

              {/* Share / Copy App Link */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  onClick={handleCopyAppUrl}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-emerald-400" />}
                  <span>{copiedLink ? 'App Link Copied!' : 'Copy App Link'}</span>
                </button>
                <button
                  onClick={handleShareApp}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share App / APK</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
