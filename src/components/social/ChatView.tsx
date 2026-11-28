import React, { useState, useEffect, useRef } from 'react';
import {
  sendMessage,
  uploadGeneralFile,
  subscribeToMessages,
  deleteMessage,
  updateChatTheme,
  isDeveloperUser
} from '../../lib/social';
import {
  POPULAR_SECRET_EMOJIS,
  encodeSecretInEmoji,
  decodeSecretFromEmoji,
  syncEmojiSecretToCloud,
  removeZeroWidthChars
} from '../../lib/emojiStego';
import {
  ArrowLeft,
  Send,
  Play,
  Volume2,
  Clock,
  Trash2,
  Phone,
  Video as VideoIcon,
  Palette,
  Shield,
  Crown,
  Paperclip,
  Check,
  HardDrive,
  Lock,
  Unlock,
  Copy,
  Eye,
  EyeOff,
  Sparkles,
  X
} from 'lucide-react';
import { CHAT_THEMES } from './ChatThemes';
import { ChatStorageModal } from './ChatStorageModal';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../../firebase';

interface Props {
  onDecodeRequest?: (url: string) => void;
  chatId: string;
  currentUser: any;
  otherUser: any;
  onBack: () => void;
  onStartCall?: (type: 'voice' | 'video') => void;
}

export function ChatView({
  chatId,
  currentUser,
  otherUser,
  onBack,
  onDecodeRequest,
  onStartCall
}: Props) {
  const [messages, setMessages] = useState<any[]>([]);
  const [text, setText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [expiryMs, setExpiryMs] = useState<number>(0);
  const [activeThemeId, setActiveThemeId] = useState<string>('emerald');
  const [showThemePicker, setShowThemePicker] = useState(false);
  const [themeNotice, setThemeNotice] = useState<string | null>(null);
  const [showChatStorage, setShowChatStorage] = useState(false);

  // Secret Emoji Composer & Reveal states
  const [showSecretEmojiDrawer, setShowSecretEmojiDrawer] = useState(false);
  const [carrierEmoji, setCarrierEmoji] = useState('❤️');
  const [secretPayloadText, setSecretPayloadText] = useState('');
  const [copiedSecretEmoji, setCopiedSecretEmoji] = useState(false);
  const [revealedMsgIds, setRevealedMsgIds] = useState<Record<string, boolean>>({});
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  // Long-press Message Context Action Menu
  const [longPressedMsg, setLongPressedMsg] = useState<any | null>(null);
  const msgPressTimerRef = useRef<any>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isOtherDeveloper = isDeveloperUser(otherUser?.email, otherUser?.username, otherUser);
  const isCurrentDeveloper = isDeveloperUser(currentUser?.email, currentUser?.username, currentUser);
  const isUserSuspended = !!currentUser?.suspended;

  const handleMsgPressStart = (msg: any) => {
    if (msgPressTimerRef.current) clearTimeout(msgPressTimerRef.current);
    msgPressTimerRef.current = setTimeout(() => {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try { navigator.vibrate(35); } catch (e) {}
      }
      setLongPressedMsg(msg);
    }, 480);
  };

  const handleMsgPressEnd = () => {
    if (msgPressTimerRef.current) {
      clearTimeout(msgPressTimerRef.current);
      msgPressTimerRef.current = null;
    }
  };

  const toggleRevealSecret = (msgId: string) => {
    setRevealedMsgIds((prev) => ({ ...prev, [msgId]: !prev[msgId] }));
  };

  const handleCopyEmojiWithSecret = async (emojiStr: string, msgId?: string) => {
    try {
      await navigator.clipboard.writeText(emojiStr);
      if (msgId) {
        setCopiedMsgId(msgId);
        setTimeout(() => setCopiedMsgId(null), 2200);
      } else {
        setCopiedSecretEmoji(true);
        setTimeout(() => setCopiedSecretEmoji(false), 2200);
      }
    } catch (e) {}
  };

  const handleSendSecretEmojiInChat = async () => {
    if (!secretPayloadText.trim() || isSending || isUserSuspended) return;
    const encoded = encodeSecretInEmoji(carrierEmoji, secretPayloadText.trim());
    const cleanSecret = secretPayloadText.trim();
    setSecretPayloadText('');
    setShowSecretEmojiDrawer(false);

    // Sync to cloud as backup
    syncEmojiSecretToCloud(carrierEmoji, cleanSecret, currentUser?.name || currentUser?.username).catch(() => {});

    // Optimistic update
    const tempId = 'temp-' + Date.now();
    setMessages((prev) => [
      ...prev,
      {
        id: tempId,
        senderId: currentUser.uid,
        text: encoded,
        secretEmojiText: cleanSecret,
        timestamp: Date.now()
      }
    ]);
    setRevealedMsgIds((prev) => ({ ...prev, [tempId]: true }));

    try {
      await sendMessage(
        chatId,
        currentUser.uid,
        encoded,
        undefined,
        expiryMs > 0 ? expiryMs : undefined,
        undefined,
        undefined,
        cleanSecret
      );
    } catch (e) {
      console.error('Failed to send secret emoji:', e);
    }
  };

  // Listen to chat document to sync theme in real-time for both participants
  useEffect(() => {
    const unsubChat = onSnapshot(doc(db, 'chats', chatId), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        if (data.theme && CHAT_THEMES[data.theme]) {
          setActiveThemeId(data.theme);
        }
      }
    });

    const unsubMsgs = subscribeToMessages(chatId, (msgs) => {
      setMessages(msgs);
      setTimeout(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }, 100);
    });

    return () => {
      unsubChat();
      unsubMsgs();
    };
  }, [chatId]);

  const currentTheme = CHAT_THEMES[activeThemeId] || CHAT_THEMES.emerald;

  const [isRomanticMode, setIsRomanticMode] = useState<boolean>(
    () => localStorage.getItem('soundlink_romantic_mode') === 'true'
  );

  useEffect(() => {
    localStorage.setItem('soundlink_romantic_mode', isRomanticMode ? 'true' : 'false');
  }, [isRomanticMode]);

  const speakSexyVoice = (messageText: string) => {
    if (!('speechSynthesis' in window) || !messageText) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(removeZeroWidthChars(messageText));
    utterance.pitch = 0.75; // sultry, lower, sexy pitch
    utterance.rate = 0.88; // slower, seductive pacing
    utterance.volume = 1.0;
    const voices = window.speechSynthesis.getVoices();
    const voice = voices.find(v => v.lang.includes('hi') || v.lang.includes('en'));
    if (voice) utterance.voice = voice;
    window.speechSynthesis.speak(utterance);
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    const msgText = text.trim();
    if (!msgText || isSending || isUserSuspended) return;

    // Detect if the pasted/typed text already contains a Zero-Width Secret Emoji!
    const decodedEmoji = decodeSecretFromEmoji(msgText);
    const detectedSecret = decodedEmoji.hasSecret ? decodedEmoji.secretMessage : undefined;

    // Optimistic Update for instant feel
    setText('');
    setMessages((prev) => [
      ...prev,
      {
        id: 'temp-' + Date.now(),
        senderId: currentUser.uid,
        text: msgText,
        secretEmojiText: detectedSecret,
        timestamp: Date.now()
      }
    ]);

    try {
      await sendMessage(
        chatId,
        currentUser.uid,
        msgText,
        undefined,
        expiryMs > 0 ? expiryMs : undefined,
        undefined,
        undefined,
        detectedSecret
      );

      // If Hot & Sexy Romantic Mode is enabled, generate a passionate sexy companion response automatically
      if (isRomanticMode) {
        setTimeout(async () => {
          const romanticReplies = [
            "Hmm... aisi aisi baatein karke aur tadpao mat mujhe, jaldi se paas aao na jaan...",
            "Uff yeh tumhari baatein, bilkul aag laga rahi hain mere andar... ssshh...",
            "Tumhare bina ek pal bhi nahi raha jata, bas tumhein apni baahon mein kas loon...",
            "Kitne hot ho tum yaar, dil karta hai bas tumhare paas hi rahu aur tumhe pyaar karu...",
            "Aaja na mere kareeb... aur thoda close aakar mujhe mehsoos karo...",
            "Bas ab chup ho jao aur sirf meri aankhon mein dekho... bohot pyaar aa raha hai tum par..."
          ];
          const randomReply = romanticReplies[Math.floor(Math.random() * romanticReplies.length)];
          const aiSenderId = otherUser?.uid || 'romantic_companion_ai';
          await sendMessage(chatId, aiSenderId, randomReply, undefined, expiryMs > 0 ? expiryMs : undefined);
          speakSexyVoice(randomReply);
        }, 1200);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSendFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isUserSuspended) {
      alert("Your account is suspended. You cannot upload files.");
      return;
    }
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.size > 150 * 1024 * 1024) {
        alert('File is too large! Please select a file smaller than 150MB.');
        return;
      }
      setIsSending(true);
      try {
        const url = await uploadGeneralFile(chatId, file, (p) => setUploadProgress(p));
        await sendMessage(chatId, currentUser.uid, '', undefined, expiryMs > 0 ? expiryMs : undefined, url, file.type);
      } catch (err) {
        console.error("Failed to send File", err);
        alert("Failed to send File.");
      } finally {
        setIsSending(false);
        setUploadProgress(0);
      }
    }
  };

  const handleSelectTheme = async (themeKey: string) => {
    const selected = CHAT_THEMES[themeKey];
    if (!selected) return;

    if (selected.isPremium && !isCurrentDeveloper) {
      setThemeNotice(`👑 "${selected.name}" is a Premium Theme unlocked exclusively for the Developer. You can select any of the Free themes.`);
      setTimeout(() => setThemeNotice(null), 4500);
      return;
    }

    setActiveThemeId(themeKey);
    setShowThemePicker(false);
    setThemeNotice(null);
    try {
      await updateChatTheme(chatId, themeKey);
    } catch (e) {
      console.error("Failed to update chat theme", e);
    }
  };

  return (
    <div className={`flex flex-col h-full ${currentTheme.containerBg} backdrop-blur-md rounded-2xl overflow-hidden border border-white/15 shadow-2xl animate-in fade-in zoom-in-95 duration-300 relative transition-all`}>
      {/* Header Bar com expo-glass */}
      <div className={`p-2.5 sm:p-4 ${currentTheme.headerBg} expo-glass-bar flex items-center justify-between gap-2 z-10 shadow-md transition-colors duration-300 border-b border-white/10`}>
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <button onClick={onBack} className="p-1.5 sm:p-2 -ml-1 text-zinc-300 hover:text-white rounded-xl expo-glass-button transition-all active:scale-95 shrink-0" title="Back">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="relative shrink-0">
            <img
              src={otherUser?.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${otherUser?.username || 'user'}`}
              alt=""
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-zinc-800 object-cover border border-white/20 shadow-md"
            />
            {isOtherDeveloper && (
              <div className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-amber-500 text-black flex items-center justify-center shadow-md">
                <Crown className="w-2.5 h-2.5" />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs sm:text-sm font-semibold text-white truncate" title={otherUser?.displayName || "Unknown User"}>
                {otherUser?.displayName || "Unknown User"}
              </span>
              {isOtherDeveloper && (
                <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-500/20 to-yellow-500/20 border border-amber-500/40 text-[9px] sm:text-[10px] font-bold text-amber-400 flex items-center gap-1 shadow-sm shrink-0 whitespace-nowrap">
                  <Shield className="w-2.5 h-2.5" /> DEVELOPER
                </span>
              )}
            </div>
            <div className="text-[10px] sm:text-[11px] text-zinc-400 truncate flex items-center gap-1">
              <span>@{otherUser?.username || "unknown"}</span>
              {isRomanticMode && (
                <span className="text-[9px] bg-rose-500/20 text-rose-300 border border-rose-500/30 px-1.5 py-0.2 rounded font-bold animate-pulse">
                  🔥 HOT & SEXY MODE ON
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Action Controls com Botões expo-glass */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Hot & Sexy Romantic Mode Toggle Button */}
          <button
            onClick={() => setIsRomanticMode(!isRomanticMode)}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all active:scale-95 flex items-center gap-1.5 border shadow-md cursor-pointer ${
              isRomanticMode
                ? 'bg-gradient-to-r from-rose-600 to-pink-600 text-white border-rose-400/80 shadow-rose-500/30 animate-pulse'
                : 'expo-glass-button text-zinc-300 hover:text-white'
            }`}
            title="Toggle Hot & Sexy Romantic Mode"
          >
            <Sparkles className="w-3.5 h-3.5 text-pink-300" />
            <span className="hidden sm:inline">Sexy Mode</span>
          </button>

          {/* Voice Call Button */}
          <button
            onClick={() => onStartCall && onStartCall('voice')}
            disabled={isUserSuspended}
            className="p-2 sm:p-2.5 rounded-xl expo-glass-button hover:border-emerald-500/50 hover:shadow-[0_0_15px_rgba(16,185,129,0.3)] text-zinc-300 hover:text-emerald-400 transition-all active:scale-95 disabled:opacity-40 cursor-pointer"
            title="Start HD Voice Call"
          >
            <Phone className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>

          {/* Video Call Button */}
          <button
            onClick={() => onStartCall && onStartCall('video')}
            disabled={isUserSuspended}
            className="p-2 sm:p-2.5 rounded-xl expo-glass-button hover:border-emerald-500/50 hover:shadow-[0_0_15px_rgba(16,185,129,0.3)] text-zinc-300 hover:text-emerald-400 transition-all active:scale-95 disabled:opacity-40 cursor-pointer"
            title="Start HD Video Call"
          >
            <VideoIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>

          {/* Theme Switcher Button */}
          <button
            onClick={() => setShowThemePicker(!showThemePicker)}
            className="p-2 sm:p-2.5 rounded-xl expo-glass-button text-zinc-300 hover:text-white transition-all active:scale-95 cursor-pointer"
            title="Change Chat Theme"
          >
            <Palette className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>

          {/* Manage This Chat's Storage */}
          <button
            onClick={() => setShowChatStorage(true)}
            className="p-2 sm:p-2.5 rounded-xl expo-glass-button hover:border-emerald-500/50 hover:shadow-[0_0_15px_rgba(16,185,129,0.3)] text-zinc-300 hover:text-emerald-400 transition-all active:scale-95 cursor-pointer"
            title="Manage Chat Storage & Shared Files"
          >
            <HardDrive className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400" />
          </button>
        </div>
      </div>

      {/* Per-Chat Storage Modal */}
      {showChatStorage && (
        <ChatStorageModal
          chatId={chatId}
          currentUser={currentUser}
          otherUser={otherUser}
          messages={messages}
          onClose={() => setShowChatStorage(false)}
        />
      )}

      {/* Theme Picker Dropdown Modal */}
      {showThemePicker && (
        <div className="absolute top-16 right-4 z-40 bg-zinc-900/98 border border-zinc-700/80 p-4 rounded-3xl shadow-2xl backdrop-blur-xl w-72 max-h-[80vh] overflow-y-auto animate-fade-in space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
            <div>
              <span className="text-xs font-bold text-white uppercase tracking-wider block">Chat Themes</span>
              <span className="text-[10px] text-zinc-400">
                {isCurrentDeveloper ? '👑 Developer VIP (All Unlocked Forever)' : 'Free & Premium Themes'}
              </span>
            </div>
            <button
              onClick={() => setShowThemePicker(false)}
              className="w-6 h-6 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white text-xs flex items-center justify-center transition-colors"
            >
              ✕
            </button>
          </div>

          {themeNotice && (
            <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-medium flex items-start gap-2 animate-fade-in">
              <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
              <span>{themeNotice}</span>
            </div>
          )}

          {/* Free Themes Section */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span> Free Themes
              </span>
              <span className="text-[9px] text-zinc-500 font-medium">All Users</span>
            </div>
            {Object.values(CHAT_THEMES).filter((th) => !th.isPremium).map((th) => (
              <button
                key={th.id}
                onClick={() => handleSelectTheme(th.id)}
                className={`w-full p-2.5 rounded-xl text-xs flex items-center justify-between transition-all ${
                  activeThemeId === th.id
                    ? 'bg-emerald-950/40 border border-emerald-500/60 text-white font-semibold shadow-sm'
                    : 'bg-zinc-950/50 hover:bg-zinc-800 text-zinc-300 border border-zinc-800/80 hover:border-zinc-700'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className={`w-3.5 h-3.5 rounded-full ${th.id === 'slate' ? 'bg-zinc-400' : th.id === 'ocean' ? 'bg-sky-400' : 'bg-emerald-400'}`} />
                  <span>{th.name}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">FREE</span>
                  {activeThemeId === th.id && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                </div>
              </button>
            ))}
          </div>

          {/* Premium Themes Section */}
          <div className="space-y-1.5 pt-2 border-t border-zinc-800/80">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                <Crown className="w-3 h-3 text-amber-400" /> Premium Themes
              </span>
              <span className="text-[9px] text-amber-400/80 font-semibold">
                {isCurrentDeveloper ? '👑 UNLOCKED' : '🔒 Developer Only'}
              </span>
            </div>
            {Object.values(CHAT_THEMES).filter((th) => th.isPremium).map((th) => {
              const isLocked = !isCurrentDeveloper;
              return (
                <button
                  key={th.id}
                  onClick={() => handleSelectTheme(th.id)}
                  className={`w-full p-2.5 rounded-xl text-xs flex items-center justify-between transition-all ${
                    activeThemeId === th.id
                      ? 'bg-amber-950/40 border border-amber-500/60 text-amber-100 font-semibold shadow-sm shadow-amber-500/10'
                      : isLocked
                      ? 'bg-zinc-950/30 hover:bg-zinc-900 text-zinc-400 border border-zinc-800/50 hover:border-amber-500/30'
                      : 'bg-zinc-950/50 hover:bg-zinc-800 text-zinc-200 border border-zinc-800/80 hover:border-amber-500/40'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className={`w-3.5 h-3.5 rounded-full ${th.id === 'gold' ? 'bg-amber-400 shadow-sm shadow-amber-400' : th.id === 'neon' ? 'bg-cyan-400' : th.id === 'amethyst' ? 'bg-purple-400' : 'bg-rose-400'}`} />
                    <span className={activeThemeId === th.id ? 'text-amber-200 font-medium' : ''}>{th.name}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {isCurrentDeveloper ? (
                      <span className="px-2 py-0.5 rounded bg-amber-500/25 text-amber-300 text-[10px] font-bold flex items-center gap-0.5">
                        <Crown className="w-2.5 h-2.5 text-amber-400" /> VIP
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-400 text-[10px] font-medium flex items-center gap-1 border border-zinc-700/60">
                        <Lock className="w-2.5 h-2.5 text-amber-400" /> Locked
                      </span>
                    )}
                    {activeThemeId === th.id && <Check className="w-3.5 h-3.5 text-amber-400" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Account Suspended Alert */}
      {isUserSuspended && (
        <div className="p-3 bg-red-950/80 border-b border-red-800 text-red-300 text-xs flex items-center justify-center gap-2 font-medium">
          ⚠️ Your account has been restricted by Developer. You cannot send messages or make calls.
        </div>
      )}

      {/* Upload Progress Modal */}
      {isSending && uploadProgress > 0 && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-zinc-900/95 text-zinc-200 px-6 py-5 rounded-3xl shadow-2xl flex flex-col items-center gap-3 border border-zinc-700 z-50 min-w-[220px] backdrop-blur-xl">
          <div className="w-9 h-9 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
          <div className="text-sm font-semibold text-white">Sending File... {Math.round(uploadProgress)}%</div>
          <div className="w-full h-2 bg-zinc-800 rounded-full overflow-hidden mt-1 shadow-inner">
            <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${uploadProgress}%` }}></div>
          </div>
        </div>
      )}

      {/* Messages Feed */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-hide">
        {messages.map((msg) => {
          const isMe = msg.senderId === currentUser.uid;
          const stegoResult = msg.text
            ? decodeSecretFromEmoji(msg.text, false)
            : { hasSecret: false, visibleEmoji: '', extraVisibleText: undefined, secretMessage: '' };
          const hasEmojiSecret = stegoResult.hasSecret || !!msg.secretEmojiText;
          const secretText = stegoResult.secretMessage || msg.secretEmojiText || '';
          const visibleCarrier = stegoResult.visibleEmoji || removeZeroWidthChars(msg.text || '').slice(0, 4) || '🤫';
          const extraVisibleText = stegoResult.extraVisibleText;
          const isRevealed = !!revealedMsgIds[msg.id];

          return (
            <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'} group items-center gap-2`}>
              {(isMe || isCurrentDeveloper) && (
                <button
                  onClick={() => deleteMessage(chatId, msg.id)}
                  className="opacity-0 group-hover:opacity-100 p-1.5 text-zinc-500 hover:text-red-400 transition-opacity cursor-pointer"
                  title="Delete Message (or long-press message)"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              <div
                onTouchStart={() => handleMsgPressStart(msg)}
                onTouchEnd={handleMsgPressEnd}
                onTouchMove={handleMsgPressEnd}
                onMouseDown={() => handleMsgPressStart(msg)}
                onMouseUp={handleMsgPressEnd}
                onMouseLeave={handleMsgPressEnd}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setLongPressedMsg(msg);
                }}
                className={`max-w-[84%] sm:max-w-[78%] rounded-2xl ${
                  isMe ? 'rounded-tr-xs' : 'rounded-tl-xs'
                } px-4 py-2.5 liquid-glass liquid-glass-specular backdrop-blur-2xl transition-all duration-300 animate-message-pop select-none ${
                  isMe ? currentTheme.myBubble : currentTheme.theirBubble
                } ${hasEmojiSecret ? 'ring-1 ring-emerald-400/50 shadow-[0_0_25px_rgba(16,185,129,0.2)]' : ''}`}
              >
                {hasEmojiSecret ? (
                  /* Secret Emoji Message Bubble */
                  <div className="flex flex-col gap-2.5 min-w-[210px]">
                    {extraVisibleText && (
                      <p className="text-sm text-white leading-relaxed break-words pb-1.5 border-b border-white/10">
                        {extraVisibleText}
                      </p>
                    )}
                    <div className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => toggleRevealSecret(msg.id)}
                        className="flex items-center gap-3 text-left group/emoji cursor-pointer"
                        title="Tap emoji to reveal or hide secret message"
                      >
                        <div className="w-12 h-12 rounded-2xl bg-black/35 border border-white/20 flex items-center justify-center text-3xl shadow-inner group-hover/emoji:scale-110 transition-transform shrink-0">
                          {visibleCarrier}
                        </div>
                        <div>
                          <div className="text-xs font-extrabold text-emerald-300 flex items-center gap-1">
                            {isRevealed ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                            <span>{isRevealed ? 'Secret Emoji Unlocked' : 'Secret Inside Emoji'}</span>
                          </div>
                          <span className="text-[10px] text-zinc-300/80 block">
                            {isRevealed ? 'Tap emoji to hide secret' : 'Tap emoji to reveal hidden message'}
                          </span>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyEmojiWithSecret(encodeSecretInEmoji(visibleCarrier, secretText), msg.id)
                          }
                          className="px-2 py-1 rounded-lg bg-black/30 hover:bg-black/50 text-[10px] font-bold text-emerald-300 border border-emerald-500/30 flex items-center gap-1 transition-all cursor-pointer"
                          title="Copy this emoji with the hidden message inside"
                        >
                          {copiedMsgId === msg.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedMsgId === msg.id ? 'Copied!' : 'Copy'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCarrierEmoji(visibleCarrier);
                            setSecretPayloadText('');
                            setShowSecretEmojiDrawer(true);
                          }}
                          className="px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-[10px] font-bold text-emerald-200 border border-emerald-400/30 transition-all cursor-pointer"
                          title={`Write a new secret message inside ${visibleCarrier}`}
                        >
                          New Secret
                        </button>
                        <button
                          type="button"
                          onClick={() => speakSexyVoice(secretText)}
                          className="p-1.5 rounded-lg bg-black/25 hover:bg-black/45 text-pink-300 transition-colors cursor-pointer"
                          title="Listen to secret message"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isRevealed && (
                      <div className="p-3 rounded-xl bg-black/45 border border-emerald-400/35 text-xs sm:text-sm text-white font-medium break-words leading-relaxed animate-fade-in-up">
                        {secretText.split(/(https?:\/\/[^\s]+)/g).map((part: string, idx: number) => {
                          if (/^https?:\/\//i.test(part)) {
                            const isSoundLink = part.includes('listenToken=') || part.includes('token=') || part.includes('share=');
                            return (
                              <a
                                key={idx}
                                href={part}
                                onClick={(e) => {
                                  if (isSoundLink && onDecodeRequest) {
                                    e.preventDefault();
                                    onDecodeRequest(part);
                                  }
                                }}
                                target={isSoundLink && onDecodeRequest ? undefined : '_blank'}
                                rel="noopener noreferrer"
                                className="text-emerald-300 hover:text-emerald-200 underline font-mono text-xs break-all"
                              >
                                {part}
                              </a>
                            );
                          }
                          return <span key={idx}>{part}</span>;
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  msg.text && (
                    <div className="flex flex-col gap-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-sm break-words leading-relaxed select-text">
                          {msg.text.split(/(https?:\/\/[^\s]+)/g).map((part: string, idx: number) => {
                            if (/^https?:\/\//i.test(part)) {
                              const isSoundLink = part.includes('listenToken=') || part.includes('token=') || part.includes('share=');
                              return (
                                <a
                                  key={idx}
                                  href={part}
                                  onClick={(e) => {
                                    if (isSoundLink && onDecodeRequest) {
                                      e.preventDefault();
                                      onDecodeRequest(part);
                                    }
                                  }}
                                  target={isSoundLink && onDecodeRequest ? undefined : '_blank'}
                                  rel="noopener noreferrer"
                                  className="text-emerald-300 hover:text-emerald-200 underline font-mono text-xs break-all"
                                >
                                  {part}
                                </a>
                              );
                            }
                            return <span key={idx}>{part}</span>;
                          })}
                        </div>
                        <button
                          onClick={() => speakSexyVoice(msg.text)}
                          className="p-1 rounded-lg bg-black/20 hover:bg-black/40 text-pink-300 transition-colors shrink-0 mt-0.5 cursor-pointer"
                          title="Listen with voice"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Interactive Decode Card if message contains a SoundLink Share URL */}
                      {(() => {
                        const match = msg.text.match(/https?:\/\/[^\s]*(?:listenToken=|token=|share=)([a-zA-Z0-9_-]+)[^\s]*/i);
                        if (!match) return null;
                        const fullShareUrl = match[0];
                        const detectedToken = match[1];
                        return (
                          <button
                            type="button"
                            onClick={() => onDecodeRequest && onDecodeRequest(fullShareUrl)}
                            className="mt-1 p-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 flex items-center justify-between gap-2 text-left transition-all active:scale-95 cursor-pointer group/link"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="w-7 h-7 rounded-lg bg-emerald-500/20 flex items-center justify-center text-emerald-300 shrink-0">
                                <Play className="w-3.5 h-3.5" />
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-emerald-200 truncate">
                                  Live SoundLink #{detectedToken}
                                </div>
                                <div className="text-[10px] text-emerald-300/80 truncate">
                                  Tap to open & decode live payload immediately
                                </div>
                              </div>
                            </div>
                            <span className="text-[10px] font-bold px-2 py-1 rounded-lg bg-emerald-500 text-emerald-950 shrink-0">
                              Open Live
                            </span>
                          </button>
                        );
                      })()}
                    </div>
                  )
                )}

                {msg.fileUrl && (
                  <div className="mt-2 flex flex-col gap-2">
                    {msg.fileType?.startsWith('image/') ? (
                      <img src={msg.fileUrl} alt="Attached image" className="max-w-full rounded-xl max-h-64 object-contain shadow" />
                    ) : msg.fileType?.startsWith('video/') ? (
                      <video src={msg.fileUrl} controls className="max-w-full rounded-xl max-h-64 shadow" />
                    ) : msg.fileType?.startsWith('audio/') ? (
                      <div className="flex flex-col gap-2">
                        <audio src={msg.fileUrl} controls className="w-full max-w-[220px] h-8 mt-1" />
                        <button
                          onClick={() => onDecodeRequest && onDecodeRequest(msg.fileUrl!)}
                          className="text-[10px] bg-black/20 hover:bg-black/40 text-white font-medium py-1.5 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-colors mt-1"
                        >
                          <Play className="w-3 h-3" />
                          Translate in Listen Mode
                        </button>
                      </div>
                    ) : (
                      <a href={msg.fileUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-300 underline font-medium">
                        View Attached Document
                      </a>
                    )}
                  </div>
                )}

                {msg.soundUrl && (
                  <div className="mt-2 flex flex-col gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold bg-black/20 p-2 rounded-lg">
                      <Volume2 className="w-4 h-4" /> SoundLink Payload
                    </div>
                    <audio src={msg.soundUrl} controls className="w-full max-w-[220px] h-8" />
                    <button
                      onClick={() => onDecodeRequest && onDecodeRequest(msg.soundUrl)}
                      className="text-[10px] bg-black/20 hover:bg-black/40 text-white font-medium py-1.5 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-colors mt-1"
                    >
                      <Play className="w-3 h-3" />
                      Translate in Listen Mode
                    </button>
                  </div>
                )}

                {msg.expiresAt && (
                  <div className="flex items-center justify-end gap-1 mt-1 text-[9px] opacity-80 font-medium">
                    <Clock className="w-3 h-3" /> Auto-deletes
                  </div>
                )}

                <div className="text-[9px] mt-1 opacity-70 text-right flex items-center justify-end gap-1.5">
                  <span>Hold to delete</span>
                  <span>·</span>
                  <span>
                    {msg.timestamp ? new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'now'}
                  </span>
                </div>
              </div>
            </div>
          );
        })}

        {messages.length === 0 && (
          <div className="text-center text-zinc-500 text-sm mt-12">
            No messages yet. Say hello or send a Secret Emoji to @{otherUser?.username || "contact"}!
          </div>
        )}
      </div>

      {/* Long-Press Message Action Modal */}
      {longPressedMsg && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in-up"
          onClick={() => setLongPressedMsg(null)}
        >
          <div
            className="w-full max-w-xs bg-zinc-950 border border-white/15 rounded-3xl p-4 shadow-2xl space-y-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
              <span className="text-xs font-bold text-white uppercase tracking-wider">Message Options</span>
              <button
                type="button"
                onClick={() => setLongPressedMsg(null)}
                className="p-1 text-zinc-400 hover:text-white rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {longPressedMsg.text && (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(longPressedMsg.text);
                  setLongPressedMsg(null);
                }}
                className="w-full py-2.5 px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-200 text-xs font-semibold flex items-center gap-2.5 transition-all cursor-pointer"
              >
                <Copy className="w-4 h-4 text-emerald-400" />
                <span>Copy Message / Secret Emoji</span>
              </button>
            )}

            {longPressedMsg.text && (
              <button
                type="button"
                onClick={() => {
                  const st = decodeSecretFromEmoji(longPressedMsg.text);
                  speakSexyVoice(st.hasSecret ? st.secretMessage : longPressedMsg.text);
                  setLongPressedMsg(null);
                }}
                className="w-full py-2.5 px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-200 text-xs font-semibold flex items-center gap-2.5 transition-all cursor-pointer"
              >
                <Volume2 className="w-4 h-4 text-pink-400" />
                <span>Listen with Voice</span>
              </button>
            )}

            <button
              type="button"
              onClick={async () => {
                const targetId = longPressedMsg.id;
                setLongPressedMsg(null);
                setMessages((prev) => prev.filter((m) => m.id !== targetId));
                await deleteMessage(chatId, targetId);
              }}
              className="w-full py-2.5 px-3 rounded-xl bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/30 text-xs font-bold flex items-center gap-2.5 transition-all cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete Message</span>
            </button>
          </div>
        </div>
      )}

      {/* Secret Emoji Drawer inside Chat */}
      {showSecretEmojiDrawer && (
        <div className="p-3.5 bg-zinc-950/95 border-t border-emerald-500/35 space-y-3 animate-fade-in-up z-20">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-bold text-white">
                Hide Secret Message Inside Emoji ({carrierEmoji})
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowSecretEmojiDrawer(false)}
              className="p-1 text-zinc-400 hover:text-white rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-hide">
            {POPULAR_SECRET_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setCarrierEmoji(em)}
                className={`w-9 h-9 rounded-xl flex items-center justify-center text-lg shrink-0 transition-all cursor-pointer ${
                  carrierEmoji === em
                    ? 'bg-emerald-500/30 border border-emerald-400 scale-105 shadow'
                    : 'bg-zinc-900 border border-zinc-800 hover:bg-zinc-800'
                }`}
              >
                {em}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={secretPayloadText}
              onChange={(e) => setSecretPayloadText(e.target.value)}
              placeholder={`Type secret message to hide inside ${carrierEmoji}...`}
              className="flex-1 bg-zinc-900 border border-zinc-700 rounded-xl px-3.5 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
            />
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (!secretPayloadText.trim()) return;
                  const stego = encodeSecretInEmoji(carrierEmoji, secretPayloadText.trim());
                  handleCopyEmojiWithSecret(stego);
                  syncEmojiSecretToCloud(carrierEmoji, secretPayloadText.trim(), currentUser?.name).catch(() => {});
                }}
                disabled={!secretPayloadText.trim()}
                className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-emerald-300 border border-emerald-500/30 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {copiedSecretEmoji ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSecretEmoji ? 'Copied!' : `Copy ${carrierEmoji}`}</span>
              </button>
              <button
                type="button"
                onClick={handleSendSecretEmojiInChat}
                disabled={!secretPayloadText.trim()}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 disabled:opacity-40 text-zinc-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send {carrierEmoji}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Input Bar com expo-glass */}
      <form
        onSubmit={handleSendText}
        className={`p-3 ${currentTheme.inputBg} expo-glass-bar border-t border-white/10 flex items-center gap-2 flex-wrap sm:flex-nowrap transition-colors duration-300`}
      >
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleSendFile}
          accept="image/*,video/*,audio/*"
          className="hidden"
          disabled={isUserSuspended}
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isUserSuspended}
          className="p-2.5 text-zinc-300 hover:text-white expo-glass-button rounded-xl transition-all shrink-0 disabled:opacity-40 cursor-pointer"
          title="Attach Image/Video/Audio"
        >
          <Paperclip className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => setShowSecretEmojiDrawer((prev) => !prev)}
          disabled={isUserSuspended}
          className={`px-2.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shrink-0 cursor-pointer border ${
            showSecretEmojiDrawer
              ? 'bg-emerald-500/25 text-emerald-300 border-emerald-400/60 shadow-[0_0_15px_rgba(16,185,129,0.3)]'
              : 'expo-glass-button text-emerald-300 border-emerald-500/30 hover:border-emerald-400'
          }`}
          title="Hide a secret message inside an emoji"
        >
          <Lock className="w-4 h-4 text-emerald-400" />
          <span className="hidden xs:inline">Emoji Secret</span>
        </button>

        <select
          value={expiryMs}
          onChange={(e) => setExpiryMs(Number(e.target.value))}
          disabled={isUserSuspended}
          className="liquid-glass-input text-zinc-300 text-xs rounded-xl px-2.5 py-2.5 border border-white/10 outline-none focus:border-emerald-500/80 disabled:opacity-40 cursor-pointer"
          title="Auto-delete timer"
        >
          <option value={0} className="bg-zinc-900 text-white">Keep</option>
          <option value={60000} className="bg-zinc-900 text-white">1 Min</option>
          <option value={3600000} className="bg-zinc-900 text-white">1 Hour</option>
          <option value={86400000} className="bg-zinc-900 text-white">24 Hours</option>
        </select>

        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={isUserSuspended}
          placeholder={isUserSuspended ? "Account suspended..." : "Type a message or paste a Secret Emoji..."}
          className="flex-1 min-w-0 liquid-glass-input rounded-xl px-4 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-emerald-500/80 transition-all disabled:opacity-40 shadow-inner border border-white/10"
        />

        <button
          type="submit"
          disabled={(!text.trim() && !isSending) || isSending || isUserSuspended}
          className="p-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-zinc-950 font-bold rounded-xl disabled:opacity-40 transition-all shrink-0 shadow-[0_0_20px_rgba(16,185,129,0.35)] active:scale-95 border border-emerald-400/50 cursor-pointer"
          title="Send"
        >
          <Send className="w-5 h-5" />
        </button>
      </form>
    </div>
  );
}
