import React, { useState, useEffect } from 'react';
import {
  POPULAR_SECRET_EMOJIS,
  encodeSecretInEmoji,
  decodeSecretFromEmoji,
  syncEmojiSecretToCloud,
  fetchCloudEmojiSecret,
  removeZeroWidthChars,
} from '../lib/emojiStego';
import { Lock, Unlock, Copy, Check, Sparkles, Send, ClipboardPaste, Eye, RefreshCw, Share2, Edit3 } from 'lucide-react';

interface EmojiSecretStudioProps {
  senderName?: string;
  activeShareUrl?: string;
  onBroadcastSecretEmoji?: (encodedEmoji: string, secretText: string) => void;
}

export const EmojiSecretStudio: React.FC<EmojiSecretStudioProps> = ({
  senderName,
  activeShareUrl,
  onBroadcastSecretEmoji,
}) => {
  const [selectedEmoji, setSelectedEmoji] = useState<string>('❤️');
  const [customEmojiInput, setCustomEmojiInput] = useState<string>('');
  const [secretMessage, setSecretMessage] = useState<string>('');
  const [encodedEmoji, setEncodedEmoji] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  // Decoder state
  const [pasteInput, setPasteInput] = useState<string>('');
  const [decodedResult, setDecodedResult] = useState<{
    hasSecret: boolean;
    visibleEmoji: string;
    extraVisibleText?: string;
    secretMessage: string;
  } | null>(null);
  const [isCheckingCloud, setIsCheckingCloud] = useState<boolean>(false);

  const activeCarrierEmoji = customEmojiInput.trim()
    ? removeZeroWidthChars(customEmojiInput.trim())
    : selectedEmoji;

  // Whenever carrier emoji or secretMessage changes, freshly encode and debounce-sync to cloud
  // so overwriting the same emoji with a new message always updates everywhere immediately
  useEffect(() => {
    const cleanSecret = removeZeroWidthChars(secretMessage).trim();
    if (cleanSecret) {
      const stego = encodeSecretInEmoji(activeCarrierEmoji, cleanSecret);
      setEncodedEmoji(stego);

      // If the user already has this same emoji pasted in the right-side test box, keep it updated with the new secret
      if (pasteInput.trim() && removeZeroWidthChars(pasteInput.trim()) === activeCarrierEmoji) {
        setPasteInput(stego);
        setDecodedResult({
          hasSecret: true,
          visibleEmoji: activeCarrierEmoji,
          secretMessage: cleanSecret,
        });
      }

      const timer = setTimeout(() => {
        syncEmojiSecretToCloud(activeCarrierEmoji, cleanSecret, senderName).catch(() => {});
      }, 350);
      return () => clearTimeout(timer);
    } else {
      setEncodedEmoji('');
    }
  }, [activeCarrierEmoji, secretMessage, senderName]);

  const handleCopySecretEmoji = async () => {
    const cleanSecret = removeZeroWidthChars(secretMessage).trim();
    if (!cleanSecret) return;
    const stego = encodeSecretInEmoji(activeCarrierEmoji, cleanSecret);
    setEncodedEmoji(stego);
    setIsSyncing(true);
    try {
      await navigator.clipboard.writeText(stego);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
      await syncEmojiSecretToCloud(activeCarrierEmoji, cleanSecret, senderName);
    } catch (e) {
      console.error('Copy failed:', e);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDecodeInput = async (val: string) => {
    setPasteInput(val);
    if (!val.trim()) {
      setDecodedResult(null);
      return;
    }

    // 1. First check embedded zero-width steganography inside the pasted string
    const directDecoded = decodeSecretFromEmoji(val, false);
    if (directDecoded.hasSecret) {
      // Wait: what if the user pasted a secret emoji AND then typed a NEW message next to it in the box?
      // If extraVisibleText is present, let them know both the hidden message AND give a 1-click button to overwrite the emoji with their newly typed text!
      setDecodedResult(directDecoded);
      return;
    }

    // 2. If plain emoji was pasted without zero-width chars, check Cloud first (most recent across all users) then local vault
    setIsCheckingCloud(true);
    try {
      const cloudSecret = await fetchCloudEmojiSecret(val);
      if (cloudSecret) {
        setDecodedResult({
          hasSecret: true,
          visibleEmoji: removeZeroWidthChars(val.trim()),
          secretMessage: cloudSecret,
        });
        return;
      }

      const vaultDecoded = decodeSecretFromEmoji(val, true);
      if (vaultDecoded.hasSecret) {
        setDecodedResult(vaultDecoded);
      } else {
        setDecodedResult({
          hasSecret: false,
          visibleEmoji: removeZeroWidthChars(val.trim()),
          secretMessage: '',
        });
      }
    } finally {
      setIsCheckingCloud(false);
    }
  };

  const handlePasteFromClipboard = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) {
        await handleDecodeInput(clip);
      }
    } catch (e) {}
  };

  // Allows overwriting an emoji with a brand new message when a user types new text onto a pasted emoji
  const handleOverwriteEmojiWithNewMessage = async (targetEmoji: string, newText: string) => {
    const cleanEmoji = removeZeroWidthChars(targetEmoji.trim()) || '❤️';
    const cleanNewText = removeZeroWidthChars(newText).trim();
    if (!cleanNewText) return;

    if (POPULAR_SECRET_EMOJIS.includes(cleanEmoji)) {
      setCustomEmojiInput('');
      setSelectedEmoji(cleanEmoji);
    } else {
      setCustomEmojiInput(cleanEmoji);
    }
    setSecretMessage(cleanNewText);
    const freshStego = encodeSecretInEmoji(cleanEmoji, cleanNewText);
    setEncodedEmoji(freshStego);
    setPasteInput(freshStego);
    setDecodedResult({
      hasSecret: true,
      visibleEmoji: cleanEmoji,
      secretMessage: cleanNewText,
    });
    try {
      await navigator.clipboard.writeText(freshStego);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
      await syncEmojiSecretToCloud(cleanEmoji, cleanNewText, senderName);
    } catch (e) {}
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 animate-card-enter">
      {/* Left Card: Hide Message Inside Emoji */}
      <div className="p-4 sm:p-5 rounded-3xl liquid-glass border border-emerald-500/30 shadow-[0_12px_40px_rgba(16,185,129,0.12)] flex flex-col justify-between gap-4 relative overflow-hidden">
        <div className="absolute -top-20 -right-20 w-44 h-44 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />

        <div className="space-y-3.5 relative z-10">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shadow-inner">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-white tracking-tight">
                  1. Hide Secret Message in Emoji
                </h3>
                <p className="text-[11px] text-zinc-400">
                  Lock or update any secret message inside any emoji
                </p>
              </div>
            </div>
            <span className="text-2xl select-none animate-bounce">{activeCarrierEmoji}</span>
          </div>

          {/* Emoji Picker Grid */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-zinc-300">Choose Carrier Emoji</label>
              <input
                type="text"
                value={customEmojiInput}
                onChange={(e) => {
                  // Always strip any old hidden zero-width payload if user pastes a secret emoji here
                  const cleaned = removeZeroWidthChars(e.target.value);
                  setCustomEmojiInput(cleaned);
                }}
                placeholder="Or paste/type emoji..."
                maxLength={12}
                className="w-36 bg-zinc-900/90 border border-zinc-700/80 rounded-lg px-2.5 py-1 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500 text-center"
              />
            </div>
            <div className="grid grid-cols-8 gap-1.5 bg-zinc-950/70 p-2 rounded-2xl border border-white/10">
              {POPULAR_SECRET_EMOJIS.map((em) => {
                const isSelected = !customEmojiInput.trim() && selectedEmoji === em;
                return (
                  <button
                    key={em}
                    type="button"
                    onClick={() => {
                      setCustomEmojiInput('');
                      setSelectedEmoji(em);
                    }}
                    className={`h-9 rounded-xl flex items-center justify-center text-lg transition-all cursor-pointer active:scale-90 ${
                      isSelected
                        ? 'bg-emerald-500/30 border border-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.4)] scale-105'
                        : 'hover:bg-zinc-800/80 border border-transparent'
                    }`}
                  >
                    {em}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Secret Text Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-zinc-300">
                Secret Message to Hide Inside {activeCarrierEmoji}
              </label>
              {activeShareUrl && (
                <button
                  type="button"
                  onClick={() =>
                    setSecretMessage((prev) => {
                      const cleanPrev = removeZeroWidthChars(prev).trim();
                      return cleanPrev ? `${cleanPrev} ${activeShareUrl}` : activeShareUrl;
                    })
                  }
                  className="text-[11px] text-emerald-400 hover:text-emerald-300 font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Share2 className="w-3 h-3" />
                  <span>Insert Active Live Link</span>
                </button>
              )}
            </div>
            <textarea
              value={secretMessage}
              onChange={(e) => {
                // Strip any accidental zero-width chars if user pasted an encoded emoji into the message field
                setSecretMessage(removeZeroWidthChars(e.target.value));
              }}
              placeholder={`Type your secret message here... You can change the message on ${activeCarrierEmoji} anytime and copy the updated emoji!`}
              className="w-full h-24 liquid-glass-input rounded-2xl p-3 text-xs sm:text-sm text-white placeholder-zinc-500 resize-none focus:border-emerald-500"
            />
          </div>
        </div>

        {/* Output & Copy Action */}
        <div className="space-y-2.5 pt-2 border-t border-white/10 relative z-10">
          {secretMessage.trim() ? (
            <div className="p-3 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-zinc-900 border border-emerald-500/50 flex items-center justify-center text-2xl shadow-lg select-all">
                  {encodedEmoji}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Secret Locked in {activeCarrierEmoji}</span>
                  </div>
                  <p className="text-[11px] text-zinc-400 truncate">
                    Hidden: &ldquo;{secretMessage.trim()}&rdquo;
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopySecretEmoji}
                  className={`px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer shadow-lg ${
                    copied
                      ? 'bg-emerald-400 text-zinc-950 shadow-emerald-500/40'
                      : 'bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-zinc-950'
                  }`}
                >
                  {isSyncing ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : copied ? (
                    <Check className="w-4 h-4" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  <span>{copied ? 'Emoji Copied!' : `Copy ${activeCarrierEmoji}`}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-2xl bg-zinc-900/50 border border-zinc-800 text-center text-xs text-zinc-500">
              Type a secret message above to lock it inside {activeCarrierEmoji}
            </div>
          )}

          {copied && (
            <p className="text-[11px] text-emerald-300 text-center font-medium animate-fade-in-up">
              Copied! Now paste and send {activeCarrierEmoji} in Chat, WhatsApp, or test it in the box on the right!
            </p>
          )}
        </div>
      </div>

      {/* Right Card: Paste or Receive Emoji to Reveal Secret */}
      <div className="p-4 sm:p-5 rounded-3xl liquid-glass border border-cyan-500/30 shadow-[0_12px_40px_rgba(6,182,212,0.12)] flex flex-col justify-between gap-4 relative overflow-hidden">
        <div className="absolute -bottom-20 -left-20 w-44 h-44 bg-cyan-500/15 rounded-full blur-3xl pointer-events-none" />

        <div className="space-y-3.5 relative z-10">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-400 shadow-inner">
                <Unlock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-white tracking-tight">
                  2. Reveal or Update Emoji Secret
                </h3>
                <p className="text-[11px] text-zinc-400">
                  Paste any secret emoji here to unlock its message or write a new message on it
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {pasteInput && (
                <button
                  type="button"
                  onClick={() => {
                    setPasteInput('');
                    setDecodedResult(null);
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 text-xs font-semibold transition-all cursor-pointer"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={handlePasteFromClipboard}
                className="px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/35 text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>Paste Emoji</span>
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <input
              type="text"
              value={pasteInput}
              onChange={(e) => handleDecodeInput(e.target.value)}
              placeholder="Paste the copied secret emoji here to reveal what's hidden inside..."
              className="w-full liquid-glass-input rounded-2xl px-4 py-3 text-base text-white placeholder-zinc-500 focus:border-cyan-400"
            />
          </div>

          {/* Decoded Output */}
          {isCheckingCloud ? (
            <div className="p-6 rounded-2xl bg-zinc-950/70 border border-cyan-500/30 flex items-center justify-center gap-2 text-xs text-cyan-300">
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>Unlocking emoji vault...</span>
            </div>
          ) : decodedResult?.hasSecret ? (
            <div className="p-4 rounded-2xl bg-gradient-to-br from-cyan-950/60 via-zinc-900 to-emerald-950/50 border border-cyan-400/50 shadow-[0_0_25px_rgba(6,182,212,0.2)] space-y-2.5 animate-message-pop">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-bold text-cyan-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Eye className="w-4 h-4 text-emerald-400" />
                  Hidden Message Unlocked from {decodedResult.visibleEmoji}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const cleanEm = decodedResult.visibleEmoji || '❤️';
                      if (POPULAR_SECRET_EMOJIS.includes(cleanEm)) {
                        setCustomEmojiInput('');
                        setSelectedEmoji(cleanEm);
                      } else {
                        setCustomEmojiInput(cleanEm);
                      }
                      setSecretMessage('');
                    }}
                    className="text-[11px] px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 font-semibold flex items-center gap-1 cursor-pointer"
                    title="Write a different secret message on this same emoji"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Write New Message on {decodedResult.visibleEmoji}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigator.clipboard.writeText(decodedResult.secretMessage)}
                    className="text-[11px] px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copy Text</span>
                  </button>
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-black/50 border border-white/10 text-sm text-white font-medium break-words leading-relaxed">
                {decodedResult.secretMessage}
              </div>

              {/* If the user typed extra text next to the pasted secret emoji in the box, allow 1-click replacing the emoji's secret with that new text! */}
              {decodedResult.extraVisibleText && (
                <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-amber-200">
                    Want to replace {decodedResult.visibleEmoji}&rsquo;s secret with &ldquo;{decodedResult.extraVisibleText}&rdquo;?
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleOverwriteEmojiWithNewMessage(
                        decodedResult.visibleEmoji,
                        decodedResult.extraVisibleText!
                      )
                    }
                    className="px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold text-[11px] shrink-0 cursor-pointer"
                  >
                    Update & Copy {decodedResult.visibleEmoji}
                  </button>
                </div>
              )}
            </div>
          ) : pasteInput.trim() ? (
            <div className="p-4 rounded-2xl bg-zinc-950/60 border border-zinc-800 text-xs text-zinc-400 text-center space-y-2">
              <p>
                No hidden message detected inside &ldquo;{removeZeroWidthChars(pasteInput.trim())}&rdquo; yet.
              </p>
              <button
                type="button"
                onClick={() => {
                  const cleanEm = removeZeroWidthChars(pasteInput.trim()).slice(0, 8) || '❤️';
                  if (POPULAR_SECRET_EMOJIS.includes(cleanEm)) {
                    setCustomEmojiInput('');
                    setSelectedEmoji(cleanEm);
                  } else {
                    setCustomEmojiInput(cleanEm);
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Hide a Secret Message in {removeZeroWidthChars(pasteInput.trim()).slice(0, 4)}</span>
              </button>
            </div>
          ) : (
            <div className="p-5 rounded-2xl bg-zinc-950/50 border border-zinc-800/80 border-dashed text-center space-y-1.5">
              <div className="text-2xl">🤫 ➡️ 💬</div>
              <p className="text-xs text-zinc-300 font-semibold">
                Works automatically in SoundLink Chat & Listen!
              </p>
              <p className="text-[11px] text-zinc-500 max-w-xs mx-auto">
                Whenever anyone sends a copied secret emoji in Chat, the hidden message automatically appears inside the message bubble!
              </p>
            </div>
          )}
        </div>

        {onBroadcastSecretEmoji && secretMessage.trim() && (
          <button
            type="button"
            onClick={() => onBroadcastSecretEmoji(encodedEmoji, secretMessage.trim())}
            className="w-full py-3 rounded-2xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-200 text-xs font-bold flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer relative z-10"
          >
            <Send className="w-4 h-4 text-cyan-400" />
            <span>Also Generate Acoustic Sound & Live Link for this Secret Emoji</span>
          </button>
        )}
      </div>
    </div>
  );
};
