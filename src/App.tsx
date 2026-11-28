import React, { useState, useRef, useEffect } from 'react';
import { apiFetch } from './lib/apiHelper';
import { downloadFileToDevice } from './lib/downloader';
import { uploadFileToGoogleDrive } from './lib/googleDrive';
import { db, auth, logoutFromFirebase, onAuthStateChanged } from './firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { App as CapApp } from '@capacitor/app';
import { CustomLoginModal } from './components/CustomLoginModal';
import { CustomUser } from './lib/customAuth';
import {
  broadcastData,
  startListening,
  generateWavBlob,
  analyzeAudioFile,
  storeImageLocally,
  storeVideoLocally,
  storeAudioLocally,
  retrieveImageLocally,
  retrieveVideoLocally,
  retrieveAudioLocally,
  computeAudioAnalysis,
} from './lib/audioProtocol';
import {
  Users,
  Mic,
  Send,
  RadioReceiver,
  Activity,
  AlertCircle,
  RefreshCw,
  Download,
  Upload,
  Keyboard,
  MicIcon,
  Image as ImageIcon,
  Video as VideoIcon,
  Music,
  CheckCircle2,
  Sparkles,
  Volume2,
  Info,
  HardDrive,
  Shield,
  Crown,
  Share2,
  Link as LinkIcon,
  KeyRound,
  Bell,
  Globe,
  Palette,
  ArrowLeft,
  Lock,
  ExternalLink,
} from 'lucide-react';
import { AudioAnalysis, DecodedPayload, ImageMetadata, VideoMetadata, AudioMetadata, MotionMode, SentHistoryItem, PayloadType } from './types';
import { ProfileSetup } from './components/social/ProfileSetup';
import { SocialTab } from './components/social/SocialTab';
import { StorageManagerModal } from './components/StorageManagerModal';
import { DeveloperPanel } from './components/social/DeveloperPanel';
import { Planet3D } from './components/Planet3D';

import { AudioReactiveImage } from './components/AudioReactiveImage';
import { ExpoGlassBar, ExpoGlassButton } from './components/ExpoGlassEffect';
import { isDeveloperUser, DEVELOPER_EMAIL } from './lib/social';

import { PWAInstallButton, TELEGRAM_CHANNEL_URL, INSTAGRAM_PROFILE_URL } from './components/PWAInstallButton';
import { ShareLinkCard } from './components/ShareLinkCard';
import { ReceivedFromLinkBanner, ManualPasteBar } from './components/ReceivedFromLinkBanner';
import { WebRTCCallService, CallSession, subscribeToIncomingCalls } from './lib/webrtcCall';
import { CallModal } from './components/social/CallModal';
import { EmojiSecretStudio } from './components/EmojiSecretStudio';
import { decodeSecretFromEmoji, fetchCloudEmojiSecret } from './lib/emojiStego';
import { 
  publishSharePayload, 
  fetchSharedPayload, 
  subscribeToLivePayload,
  publishLiveAcousticBroadcast,
  subscribeToLiveAcousticBroadcast,
  playAcousticSoundForPayload, 
  buildShareUrl,
  createPayloadToken,
  parseShareLinkInput,
} from './lib/shareLink';

const APP_THEMES = [
  { id: 'emerald', name: 'Emerald Matrix', iconColor: 'text-emerald-400', badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30', orb1: 'liquid-orb-emerald', orb2: 'liquid-orb-cyan', orb3: 'liquid-orb-violet' },
  { id: 'neon', name: 'Cyber Neon', iconColor: 'text-cyan-400', badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30', orb1: 'liquid-orb-cyan', orb2: 'liquid-orb-violet', orb3: 'liquid-orb-emerald' },
  { id: 'gold', name: 'Royal Gold', iconColor: 'text-amber-400', badge: 'bg-amber-500/20 text-amber-300 border-amber-500/30', orb1: 'liquid-orb-amber', orb2: 'liquid-orb-violet', orb3: 'liquid-orb-emerald' },
  { id: 'amethyst', name: 'Midnight Amethyst', iconColor: 'text-purple-400', badge: 'bg-purple-500/20 text-purple-300 border-purple-500/30', orb1: 'liquid-orb-violet', orb2: 'liquid-orb-rose', orb3: 'liquid-orb-cyan' },
  { id: 'crimson', name: 'Sunset Rose', iconColor: 'text-rose-400', badge: 'bg-rose-500/20 text-rose-300 border-rose-500/30', orb1: 'liquid-orb-rose', orb2: 'liquid-orb-amber', orb3: 'liquid-orb-violet' },
  { id: 'slate', name: 'Stealth Obsidian', iconColor: 'text-zinc-300', badge: 'bg-zinc-700/30 text-zinc-200 border-zinc-600/40', orb1: 'liquid-orb-cyan', orb2: 'liquid-orb-violet', orb3: 'liquid-orb-emerald' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<'send' | 'receive' | 'social'>('send');
  const [user, setUser] = useState<any>(() => {
    try {
      const cached = localStorage.getItem('soundlink_user');
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [userProfile, setUserProfile] = useState<any>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [showProfileSetup, setShowProfileSetup] = useState(false);
  const [showStorageManager, setShowStorageManager] = useState(false);
  const [showDevPanel, setShowDevPanel] = useState(false);
  const [showCustomLoginModal, setShowCustomLoginModal] = useState(false);
  const [show3DPlanet, setShow3DPlanet] = useState(true);
  const [showEmojiVault, setShowEmojiVault] = useState(false);
  const [appTheme, setAppTheme] = useState<string>(() => {
    return localStorage.getItem('soundlink_app_theme') || 'emerald';
  });
  const [showThemeModal, setShowThemeModal] = useState(false);

  const activeAppTheme = APP_THEMES.find(t => t.id === appTheme) || APP_THEMES[0];

  const handleSelectAppTheme = (themeId: string) => {
    setAppTheme(themeId);
    localStorage.setItem('soundlink_app_theme', themeId);
    document.documentElement.setAttribute('data-theme', themeId);
  };
  
  // Permanent Firebase Authentication Session Restoration via onAuthStateChanged
  useEffect(() => {
    let isMounted = true;
    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      try {
        if (fbUser) {
          const userRef = doc(db, 'users', fbUser.uid);
          const snap = await getDoc(userRef);
          const isDev = isDeveloperUser(fbUser.email);
          let profileData: any = snap.exists() ? snap.data() : null;

          if (!profileData) {
            const cleanName = fbUser.displayName || fbUser.email?.split('@')[0] || 'User';
            const username = fbUser.email?.includes('@soundlink.app')
              ? fbUser.email.split('@')[0]
              : (cleanName.toLowerCase().replace(/[^a-z0-9]/g, '') || fbUser.uid.slice(0, 8));
            profileData = {
              uid: fbUser.uid,
              email: fbUser.email || `${fbUser.uid}@soundlink.app`,
              displayName: cleanName,
              username,
              photoURL: fbUser.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${cleanName}`,
              createdAt: Date.now(),
              lastLogin: Date.now(),
              lastActive: Date.now(),
              online: true,
              role: isDev ? 'developer' : 'user',
              isDeveloper: isDev
            };
            await setDoc(userRef, profileData, { merge: true });
          } else {
            if (isDev && profileData.role !== 'developer') {
              profileData.role = 'developer';
              profileData.isDeveloper = true;
              await setDoc(userRef, { role: 'developer', isDeveloper: true }, { merge: true });
            }
            await setDoc(userRef, { lastLogin: Date.now(), lastActive: Date.now(), online: true }, { merge: true });
          }

          if (isMounted) {
            const currentUserObj = {
              uid: fbUser.uid,
              name: profileData.displayName || fbUser.displayName || 'User',
              email: fbUser.email || profileData.email,
              picture: profileData.photoURL || fbUser.photoURL || '',
              username: profileData.username
            };
            setUser(currentUserObj);
            setUserProfile(profileData);
            localStorage.setItem('soundlink_user', JSON.stringify(currentUserObj));
            setShowCustomLoginModal(false);
          }
        } else {
          if (isMounted) {
            setUser(null);
            setUserProfile(null);
            localStorage.removeItem('soundlink_user');
          }
        }
      } catch (err) {
        console.warn("Auth initialization notice:", err);
      } finally {
        if (isMounted) {
          setAuthLoading(false);
        }
      }
    });

    return () => {
      isMounted = false;
      unsubAuth();
    };
  }, []);

  // Global incoming call subscription for real-time ring, vibrate, and notifications across all tabs
  const callServiceRef = useRef<WebRTCCallService>(new WebRTCCallService());
  const [activeCallSession, setActiveCallSession] = useState<CallSession | null>(null);
  const [isIncomingCall, setIsIncomingCall] = useState(false);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default'
  );

  useEffect(() => {
    if (!user?.uid) return;
    const unsubCall = subscribeToIncomingCalls(user.uid, (call) => {
      setActiveCallSession(call);
      setIsIncomingCall(true);
    });
    return unsubCall;
  }, [user?.uid]);

  const handleStartCallFromSocial = async (type: 'voice' | 'video', targetUser: any, chatId: string) => {
    if (!user) return;
    const callerPeer = {
      uid: user.uid,
      name: userProfile?.displayName || user.displayName || 'You',
      photoURL: userProfile?.photoURL || user.photoURL || '',
    };
    const receiverPeer = {
      uid: targetUser.uid,
      name: targetUser.displayName || targetUser.name || 'User',
      photoURL: targetUser.photoURL || '',
    };
    try {
      const callId = await callServiceRef.current.initiateCall(chatId, callerPeer, receiverPeer, type);
      const session: CallSession = {
        id: callId,
        chatId,
        caller: callerPeer,
        receiver: receiverPeer,
        type,
        status: 'ringing',
        createdAt: Date.now()
      };
      setActiveCallSession(session);
      setIsIncomingCall(false);
    } catch (err: any) {
      console.error("Failed to start call:", err);
    }
  };

  // Handle Action clicks from Service Worker Push Notifications (e.g. Answer or Decline buttons)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleSWMessage = (event: MessageEvent) => {
      if (event.data?.type === 'ANSWER_CALL' && event.data?.callId) {
        if (activeCallSession && activeCallSession.id === event.data.callId) {
          callServiceRef.current.answerCall(activeCallSession).catch(() => {});
        }
      } else if (event.data?.type === 'DECLINE_CALL' && event.data?.callId) {
        callServiceRef.current.declineCall(event.data.callId).catch(() => {});
        setActiveCallSession(null);
        setIsIncomingCall(false);
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSWMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSWMessage);
    };
  }, [activeCallSession]);

  function urlBase64ToUint8Array(base64String: string) {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding).replace(/\-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }

  function getOrCreateDeviceId(): string {
    if (typeof window === 'undefined') return 'server_device';
    let devId = localStorage.getItem('soundlink_device_id');
    if (!devId) {
      devId = 'dev_' + Math.random().toString(36).substring(2, 10) + '_' + Date.now();
      localStorage.setItem('soundlink_device_id', devId);
    }
    return devId;
  }

  const subscribePush = async (userUid?: string) => {
    const targetUid = userUid || user?.uid;
    if (!targetUid) return;
    if (typeof window === 'undefined' || typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      return;
    }
    try {
      if ('serviceWorker' in navigator && 'PushManager' in window) {
        let reg = await navigator.serviceWorker.getRegistration();
        if (!reg) {
          reg = await navigator.serviceWorker.register('/sw.js');
        }
        const readyReg = await navigator.serviceWorker.ready;
        let subscription = await readyReg.pushManager.getSubscription();

        if (!subscription) {
          const res = await apiFetch('/api/vapid-public-key');
          const vapidPublicKey = await res.text();
          const convertedVapidKey = urlBase64ToUint8Array(vapidPublicKey);

          subscription = await readyReg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: convertedVapidKey
          });
        }

        const deviceId = getOrCreateDeviceId();
        const deviceData = {
          deviceId,
          userId: targetUid,
          subscription: subscription.toJSON(),
          userAgent: navigator.userAgent,
          updatedAt: Date.now(),
          platform: /Android/i.test(navigator.userAgent) ? 'android' : /iPhone|iPad|iPod/i.test(navigator.userAgent) ? 'ios' : 'web'
        };

        // Securely associate this device token with the user's UID in Firestore subcollection
        await setDoc(doc(db, 'users', targetUid, 'devices', deviceId), deviceData, { merge: true });
        // Also maintain top-level pushSubscription for backward compatibility
        await setDoc(doc(db, 'users', targetUid), { pushSubscription: subscription.toJSON() }, { merge: true });
        // Register with server multi-device broadcast registry
        apiFetch('/api/register-device', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(deviceData)
        }).catch(() => {});
      }
    } catch (err) {
      console.warn("Push subscription notice:", err);
    }
  };

  const removeCurrentDeviceSubscription = async (userUid: string) => {
    try {
      const deviceId = getOrCreateDeviceId();
      // Remove from server multi-device registry
      apiFetch('/api/unregister-device', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userUid, deviceId })
      }).catch(() => {});

      const { deleteDoc } = await import('firebase/firestore');
      await deleteDoc(doc(db, 'users', userUid, 'devices', deviceId));
      if ('serviceWorker' in navigator && 'PushManager' in window) {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await sub.unsubscribe();
        }
      }
    } catch (e) {
      console.warn("Device token cleanup notice:", e);
    }
  };

  const handleEnableNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      console.warn("Push notifications are not supported in this browser environment.");
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
      if (perm === 'granted') {
        if (user?.uid) {
          await subscribePush(user.uid);
        }
      }
    } catch (e) {
      console.warn("Permission request failed or not allowed in iframe:", e);
    }
  };

  useEffect(() => {
    if (!user?.uid) return;
    if (typeof window !== 'undefined' && 'Notification' in window) {
      try {
        setNotifPermission(Notification.permission);
        if (Notification.permission === 'granted') {
          subscribePush(user.uid).catch(() => {});
        }
      } catch (e) {
        console.warn("Notification permission check skipped:", e);
      }
    }
  }, [user?.uid]);

  // Auto-Start Microphone & Live Frequency Receiver when opening the Listen (receive) tab,
  // and cleanly close microphone when switching away from receive tab.
  useEffect(() => {
    if (activeTab !== 'receive') {
      if (stopListeningRef.current) {
        stopListeningRef.current();
        stopListeningRef.current = null;
        setIsListening(false);
        setLiveHex('');
        setAudioAnalysis({ overall: 0, bass: 0, mid: 0, treble: 0 });
      }
      return;
    }

    // Automatically start microphone frequency listener as soon as Receive tab opens
    const timer = setTimeout(() => {
      if (!stopListeningRef.current) {
        startMic();
      }
    }, 120);

    // Subscribe to live cross-device acoustic frequency transmissions while on Receive tab
    const unsubLiveFreq = subscribeToLiveAcousticBroadcast(async (signal) => {
      setReceiveError('');
      setLiveHex(
        `LIVE_FREQUENCY_LOCKED: [1000Hz-3100Hz] Signal #${signal.token} from ${signal.senderName || 'Broadcaster'}...`
      );

      const tryResolveLiveSignal = async (attempt: number = 1) => {
        try {
          const decoded = await fetchSharedPayload(signal.token, signal.type, signal.text);
          if (decoded && (decoded.imageDataUrl || decoded.videoDataUrl || decoded.audioDataUrl || decoded.text)) {
            handleDecodedPayload(decoded);
            setLiveHex(
              `END_OF_MESSAGE (LIVE_FREQUENCY_DECODED #${signal.token} - ${decoded.type.toUpperCase()})`
            );
          } else if (attempt < 4) {
            setTimeout(() => tryResolveLiveSignal(attempt + 1), 900);
          }
        } catch {
          if (attempt < 4) {
            setTimeout(() => tryResolveLiveSignal(attempt + 1), 900);
          }
        }
      };

      tryResolveLiveSignal(1);
    });

    return () => {
      clearTimeout(timer);
      unsubLiveFreq();
    };
  }, [activeTab]);

  const processLoggedInUser = async (fbUser: any) => {
    const u = {
      uid: fbUser.uid,
      name: fbUser.displayName,
      email: fbUser.email,
      picture: fbUser.photoURL,
    };
    setUser(u);
    localStorage.setItem('soundlink_user', JSON.stringify(u));
    
    const isDev = isDeveloperUser(fbUser.email);
    const userRef = doc(db, 'users', fbUser.uid);
    const userDoc = await getDoc(userRef);

    const baseLoginData = {
      joined: true,
      online: true,
      lastLogin: Date.now(),
      lastActive: Date.now()
    };
    
    if (userDoc.exists()) {
      const data = userDoc.data();
      if (isDev && data.role !== 'developer') {
        await setDoc(userRef, { ...baseLoginData, role: 'developer', isDeveloper: true }, { merge: true });
        data.role = 'developer';
        data.isDeveloper = true;
      } else {
        await setDoc(userRef, baseLoginData, { merge: true });
      }
      setUserProfile(data);
      if (!data.username) setShowProfileSetup(true);
    } else {
      const newProfile: any = { 
        uid: u.uid,
        email: u.email,
        displayName: u.name,
        photoURL: u.picture,
        createdAt: Date.now(),
        ...baseLoginData
      };
      if (isDev) {
        newProfile.role = 'developer';
        newProfile.isDeveloper = true;
      }
      await setDoc(userRef, newProfile);
      setUserProfile(newProfile);
      setShowProfileSetup(true);
    }
  };

  const handleCustomLoginSuccess = async (customUser: CustomUser) => {
    const resolvedEmail = customUser.email || `${customUser.username}@soundlink.app`;
    const resolvedPicture = customUser.photoURL || '';
    const u = {
      uid: customUser.uid,
      name: customUser.name,
      email: resolvedEmail,
      picture: resolvedPicture,
      username: customUser.username
    };
    setUser(u);
    localStorage.setItem('soundlink_user', JSON.stringify(u));
    setShowCustomLoginModal(false);

    const userRef = doc(db, 'users', customUser.uid);
    const docSnap = await getDoc(userRef);
    const baseLoginData = {
      joined: true,
      online: true,
      lastLogin: Date.now(),
      lastActive: Date.now()
    };

    if (docSnap.exists()) {
      const data = docSnap.data();
      await setDoc(userRef, baseLoginData, { merge: true });
      setUserProfile(data);
    } else {
      const newProfile = {
        uid: customUser.uid,
        username: customUser.username,
        displayName: customUser.name,
        email: resolvedEmail,
        photoURL: resolvedPicture,
        isDeveloper: customUser.isDeveloper,
        role: customUser.role,
        createdAt: Date.now(),
        ...baseLoginData
      };
      await setDoc(userRef, newProfile);
      setUserProfile(newProfile);
    }
  };

  // Background app state and heartbeat listener (isolated to user?.uid so modals/popups never re-register it)
  useEffect(() => {
    if (!user?.uid) return;
    let heartbeatInterval: any;
    let appStateSub: any;
    let isCancelled = false;

    const setupBackgroundListener = async () => {
      try {
        const sub = await CapApp.addListener('appStateChange', async (state) => {
          if (user?.uid) {
            try {
              await setDoc(doc(db, 'users', user.uid), {
                online: state.isActive,
                lastActive: Date.now(),
                joined: true
              }, { merge: true });
            } catch (e) {}
          }
        });
        if (isCancelled) {
          sub.remove();
        } else {
          appStateSub = sub;
        }

        heartbeatInterval = setInterval(async () => {
          if (user?.uid) {
            try {
              await setDoc(doc(db, 'users', user.uid), {
                lastActive: Date.now(),
                online: true,
                joined: true
              }, { merge: true });
            } catch (e) {}
          }
        }, 30000);
      } catch (e) {
        console.warn('Background app listener setup failed:', e);
      }
    };

    setupBackgroundListener();

    return () => {
      isCancelled = true;
      if (heartbeatInterval) clearInterval(heartbeatInterval);
      if (appStateSub) appStateSub.remove();
    };
  }, [user?.uid]);

  // Unified Back Navigation handler (works for UI Back buttons, browser popstate, and Android hardware Back)
  useEffect(() => {
    const performBackStep = (): boolean => {
      // 1. Let SocialTab close any internal modal or active ChatView first
      const internalEvent = new CustomEvent('soundlink-internal-back', { cancelable: true });
      const notHandledInternally = window.dispatchEvent(internalEvent);
      if (!notHandledInternally) return true;

      // 2. Close any open top-level modal
      if (showThemeModal) {
        setShowThemeModal(false);
        return true;
      }
      if (showProfileSetup) {
        setShowProfileSetup(false);
        return true;
      }
      if (showStorageManager) {
        setShowStorageManager(false);
        return true;
      }
      if (showDevPanel) {
        setShowDevPanel(false);
        return true;
      }
      if (showCustomLoginModal) {
        setShowCustomLoginModal(false);
        return true;
      }

      // 3. Step back to Broadcast (send) tab if currently on Listen or Chat tab
      if (activeTab !== 'send') {
        setActiveTab('send');
        return true;
      }

      return false;
    };

    const handlePopState = () => {
      performBackStep();
    };
    window.addEventListener('popstate', handlePopState);

    // Handle Android Hardware Back Button via Capacitor for APK / WebView
    let backButtonSub: any;
    let isCancelled = false;
    const setupBackButton = async () => {
      try {
        const sub = await CapApp.addListener('backButton', () => {
          const handled = performBackStep();
          if (!handled) {
            CapApp.minimizeApp();
          }
        });
        if (isCancelled) {
          sub.remove();
        } else {
          backButtonSub = sub;
        }
      } catch (e) {
        console.warn('Back button listener setup failed:', e);
      }
    };
    setupBackButton();

    return () => {
      isCancelled = true;
      window.removeEventListener('popstate', handlePopState);
      if (backButtonSub) backButtonSub.remove();
    };
  }, [activeTab, showThemeModal, showProfileSetup, showStorageManager, showDevPanel, showCustomLoginModal]);

  const handleNavigateTab = (targetTab: 'send' | 'receive' | 'social') => {
    if (targetTab !== activeTab) {
      try {
        window.history.pushState({ tab: targetTab }, '', window.location.pathname + window.location.search);
      } catch (e) {}
      setActiveTab(targetTab);
    }
  };

  const handleGlobalBack = () => {
    const internalEvent = new CustomEvent('soundlink-internal-back', { cancelable: true });
    const notHandledInternally = window.dispatchEvent(internalEvent);
    if (!notHandledInternally) return;

    if (showThemeModal) return setShowThemeModal(false);
    if (showProfileSetup) return setShowProfileSetup(false);
    if (showStorageManager) return setShowStorageManager(false);
    if (showDevPanel) return setShowDevPanel(false);
    if (showCustomLoginModal) return setShowCustomLoginModal(false);
    if (activeTab !== 'send') {
      setActiveTab('send');
    }
  };

  const handleLogout = async () => {
    try {
      if (user?.uid) {
        await removeCurrentDeviceSubscription(user.uid);
        await setDoc(doc(db, 'users', user.uid), { online: false, lastActive: Date.now() }, { merge: true });
      }
      await logoutFromFirebase();
    } catch (e) {
      console.warn("Logout notice:", e);
    } finally {
      setUser(null);
      setUserProfile(null);
      setSentHistory([]);
      localStorage.removeItem('soundlink_user');
      localStorage.removeItem('soundlink_current_user');
    }
  };



  // Transmit State
  const [sendMode, setSendMode] = useState<'text' | 'image' | 'video' | 'audio'>('image'); // Default to image
  const [message, setMessage] = useState('');
  const [realImageDataUrl, setRealImageDataUrl] = useState<string | null>(null);
  const [realImageMeta, setRealImageMeta] = useState<ImageMetadata | null>(null);
  const [imageAcousticToken, setImageAcousticToken] = useState<string>('');
  
  const [realVideoDataUrl, setRealVideoDataUrl] = useState<string | null>(null);
  const [realVideoMeta, setRealVideoMeta] = useState<VideoMetadata | null>(null);
  const [videoAcousticToken, setVideoAcousticToken] = useState<string>('');

  const [realAudioDataUrl, setRealAudioDataUrl] = useState<string | null>(null);
  const [realAudioMeta, setRealAudioMeta] = useState<AudioMetadata | null>(null);
  const [audioAcousticToken, setAudioAcousticToken] = useState<string>('');
  
  const [isSending, setIsSending] = useState(false);
  const [sendProgress, setSendProgress] = useState(0);
  const [isDictating, setIsDictating] = useState(false);
  const [broadcastExpiryMs, setBroadcastExpiryMs] = useState<number>(0);
  const [dictationNotice, setDictationNotice] = useState('');
  const [sentHistory, setSentHistory] = useState<SentHistoryItem[]>([]);
  const [transmissionSpeed, setTransmissionSpeed] = useState<'ultra' | 'turbo' | 'standard'>('ultra');

  const getSpeedTimings = (speed: 'ultra' | 'turbo' | 'standard') => {
    switch (speed) {
      case 'turbo':
        return { toneDur: 0.040, pauseDur: 0.015, label: 'Turbo (~1.1s)' };
      case 'standard':
        return { toneDur: 0.065, pauseDur: 0.022, label: 'Standard (~1.8s)' };
      case 'ultra':
      default:
        return { toneDur: 0.050, pauseDur: 0.018, label: 'Ultra Fast (~1.4s)' };
    }
  };
  
  // Share Link State
  const [textAcousticToken, setTextAcousticToken] = useState<string>('');
  const [generatedShareUrl, setGeneratedShareUrl] = useState<string>('');
  const [lastSharedToken, setLastSharedToken] = useState<string>('');
  const [isPublishingShare, setIsPublishingShare] = useState<boolean>(false);
  const sharePublishRequestIdRef = useRef<number>(0);
  const publishedPayloadKeyRef = useRef<string>('');
  const [isUploadingToDrive, setIsUploadingToDrive] = useState<boolean>(false);
  const [googleDriveLink, setGoogleDriveLink] = useState<string | null>(null);

  // Link Recipient State (Listen tab)
  const [linkReceivedPayload, setLinkReceivedPayload] = useState<DecodedPayload | null>(null);
  const [isPlayingLinkSound, setIsPlayingLinkSound] = useState<boolean>(false);
  const [linkSoundProgress, setLinkSoundProgress] = useState<number>(0);
  const [isManualDecoding, setIsManualDecoding] = useState<boolean>(false);

  // Audio Motion State
  const [motionMode, setMotionMode] = useState<MotionMode>('pulse');
  const [isTestingSound, setIsTestingSound] = useState(false);
  const [audioAnalysis, setAudioAnalysis] = useState<AudioAnalysis>({
    overall: 0,
    bass: 0,
    mid: 0,
    treble: 0,
  });

  const sendCanvasRef = useRef<HTMLCanvasElement>(null);
  const imageUploadRef = useRef<HTMLInputElement>(null);
  const videoUploadRef = useRef<HTMLInputElement>(null);
  const audioUploadRef = useRef<HTMLInputElement>(null);

  // Receive State
  const [isListening, setIsListening] = useState(false);
  const [receivedMessages, setReceivedMessages] = useState<DecodedPayload[]>([]);
  const [liveHex, setLiveHex] = useState<string>('');
  const [receiveError, setReceiveError] = useState<string>('');
  const [aiInsights, setAiInsights] = useState<Record<string, { loading: boolean; result?: string; error?: string }>>({});
  const receiveCanvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const stopListeningRef = useRef<(() => void) | null>(null);

  const handleGetInsight = async (
    msgId: string,
    text?: string,
    dataUrl?: string,
    mimeType?: string,
    meta?: any,
    type?: PayloadType,
    token?: string
  ) => {
    setAiInsights((prev) => ({ ...prev, [msgId]: { loading: true } }));
    try {
      const payload: any = {
        query: text
          ? `Analyze this text: ${text}`
          : 'Perform a comprehensive Deep Analysis on this media payload and explain its content, signal integrity, and technical profile.',
        mimeType: mimeType || meta?.mimeType || 'image/png',
        meta,
        type,
        token,
      };

      if (dataUrl) {
        if (dataUrl.startsWith('blob:')) {
          try {
            const response = await fetch(dataUrl);
            const blob = await response.blob();
            if (blob.size <= 12 * 1024 * 1024) {
              const base64 = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onloadend = () => resolve(reader.result as string);
                reader.onerror = reject;
                reader.readAsDataURL(blob);
              });
              payload.imageDataUrl = base64;
            }
          } catch (blobErr) {
            console.warn('Blob read notice for Deep Analysis:', blobErr);
          }
        } else {
          payload.imageDataUrl = dataUrl;
        }
      }

      const res = await apiFetch('/api/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to run Deep Analysis');

      const analysisText = data.result || data.text || 'Deep Analysis completed.';
      setAiInsights((prev) => ({ ...prev, [msgId]: { loading: false, result: analysisText } }));
    } catch (err: any) {
      setAiInsights((prev) => ({ ...prev, [msgId]: { loading: false, error: err.message } }));
    }
  };

  useEffect(() => {
    // Only clean up microphone on unmount.
    // Microphone is NEVER auto-started without explicit user action.
    return () => {
      if (stopListeningRef.current) stopListeningRef.current();
    };
  }, []);

  // Listen Tab: Detect URL share link on mount (?listenToken=... or legacy ?share=/token=)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hasLinkParams =
      window.location.search.includes('listenToken=') ||
      window.location.search.includes('share=') ||
      window.location.search.includes('token=') ||
      window.location.hash.includes('listenToken=') ||
      window.location.hash.includes('token=');

    if (!hasLinkParams) return;

    const parsedLink = parseShareLinkInput(window.location.href);
    if (!parsedLink?.token) return;

    const { token, typeHint, textHint } = parsedLink;

    // 1. Direct navigation to Listen tab
    setActiveTab('receive');
    setReceiveError(null);
    setLiveHex(`LIVE_LINK_DETECTED: Acoustic Token [#${token}]! Loading live payload...`);

    // 2. Fetch and decode payload immediately
    (async () => {
      try {
        const payload = await fetchSharedPayload(token, typeHint, textHint);
        if (payload) {
          setLinkReceivedPayload(payload);
          setReceivedMessages((prev) => {
            const filtered = prev.filter((p) => p.token !== token);
            return [payload, ...filtered];
          });
          setLiveHex(`DECODED_FROM_LIVE_LINK: Token [#${token}] - ${payload.type.toUpperCase()} ready!`);
        }
      } catch (err: any) {
        console.warn('Initial link fetch warning, awaiting live stream:', err);
      }
    })();

    // 3. Subscribe in real-time to Firestore shared_payloads so any live update or media upload appears automatically
    const unsubLive = subscribeToLivePayload(
      token,
      (livePayload) => {
        setReceiveError(null);
        setLinkReceivedPayload(livePayload);
        setReceivedMessages((prev) => {
          const filtered = prev.filter((p) => p.token !== token);
          return [livePayload, ...filtered];
        });
        setLiveHex(`LIVE_LINK_SYNCED: Token [#${token}] - ${livePayload.type.toUpperCase()} active!`);
      },
      typeHint,
      textHint
    );

    return () => {
      unsubLive();
    };
  }, []);

  // Resolves the currently active broadcast payload and ensures a consistent canonical token
  const resolveActivePayload = (): {
    type: PayloadType;
    token: string;
    dataUrl?: string;
    meta?: any;
    text?: string;
    file?: File;
  } | null => {
    if (sendMode === 'text') {
      const cleanMsg = message.trim();
      if (!cleanMsg) return null;
      const token = createPayloadToken('text', cleanMsg);
      return { type: 'text', token, text: cleanMsg };
    }
    if (sendMode === 'image' && realImageDataUrl) {
      const token = imageAcousticToken || createPayloadToken('image');
      const local = retrieveImageLocally(token);
      return { type: 'image', token, dataUrl: realImageDataUrl, meta: realImageMeta, file: local?.file };
    }
    if (sendMode === 'video' && realVideoDataUrl) {
      const token = videoAcousticToken || createPayloadToken('video');
      const local = retrieveVideoLocally(token);
      return { type: 'video', token, dataUrl: realVideoDataUrl, meta: realVideoMeta, file: local?.file };
    }
    if (sendMode === 'audio' && realAudioDataUrl) {
      const token = audioAcousticToken || createPayloadToken('audio');
      const local = retrieveAudioLocally(token);
      return { type: 'audio', token, dataUrl: realAudioDataUrl, meta: realAudioMeta, file: local?.file };
    }
    return null;
  };

  // Unified auto-sync effect: reliably generates the canonical share link whenever a payload is created or updated
  useEffect(() => {
    const active = resolveActivePayload();

    if (!active) {
      if (sendMode === 'text' && textAcousticToken) {
        setTextAcousticToken('');
      }
      setGeneratedShareUrl('');
      setLastSharedToken('');
      return;
    }

    // Keep mode token state aligned with the resolved canonical token
    if (active.type === 'text' && textAcousticToken !== active.token) {
      setTextAcousticToken(active.token);
    } else if (active.type === 'image' && imageAcousticToken !== active.token) {
      setImageAcousticToken(active.token);
    } else if (active.type === 'video' && videoAcousticToken !== active.token) {
      setVideoAcousticToken(active.token);
    } else if (active.type === 'audio' && audioAcousticToken !== active.token) {
      setAudioAcousticToken(active.token);
    }

    const canonicalUrl = buildShareUrl(active.token);
    setGeneratedShareUrl(canonicalUrl);
    setLastSharedToken(active.token);

    const publishKey = `${active.type}|${active.token}|${broadcastExpiryMs}`;
    if (publishedPayloadKeyRef.current === publishKey) {
      return;
    }

    const requestId = ++sharePublishRequestIdRef.current;
    const debounceMs = active.type === 'text' ? 320 : 60;

    const timer = setTimeout(() => {
      setIsPublishingShare(true);
      publishSharePayload({
        type: active.type,
        token: active.token,
        dataUrl: active.dataUrl,
        file: active.file,
        meta: active.meta,
        text: active.text,
        expiresIn: broadcastExpiryMs > 0 ? broadcastExpiryMs : undefined,
        senderName: userProfile?.username || user?.displayName || user?.name || 'SoundLink User',
      })
        .then(({ shareUrl, token: publishedToken }) => {
          if (sharePublishRequestIdRef.current !== requestId) return;
          publishedPayloadKeyRef.current = publishKey;
          setGeneratedShareUrl(shareUrl);
          setLastSharedToken(publishedToken);
        })
        .catch((err) => {
          console.error('Failed to auto-publish share payload:', err);
        })
        .finally(() => {
          if (sharePublishRequestIdRef.current === requestId) {
            setIsPublishingShare(false);
          }
        });
    }, debounceMs);

    return () => {
      clearTimeout(timer);
    };
  }, [
    sendMode,
    message,
    realImageDataUrl,
    realImageMeta,
    imageAcousticToken,
    realVideoDataUrl,
    realVideoMeta,
    videoAcousticToken,
    realAudioDataUrl,
    realAudioMeta,
    audioAcousticToken,
    broadcastExpiryMs,
  ]);

  // Publish or re-publish share link on demand (e.g. Broadcast / Download / Manual Regenerate)
  const ensureAndPublishShareLink = async (forceRepublish: boolean = false): Promise<string | null> => {
    const active = resolveActivePayload();
    if (!active) return null;

    if (active.type === 'text' && textAcousticToken !== active.token) {
      setTextAcousticToken(active.token);
    } else if (active.type === 'image' && imageAcousticToken !== active.token) {
      setImageAcousticToken(active.token);
    } else if (active.type === 'video' && videoAcousticToken !== active.token) {
      setVideoAcousticToken(active.token);
    } else if (active.type === 'audio' && audioAcousticToken !== active.token) {
      setAudioAcousticToken(active.token);
    }

    const canonicalUrl = buildShareUrl(active.token);
    setGeneratedShareUrl(canonicalUrl);
    setLastSharedToken(active.token);

    const publishKey = `${active.type}|${active.token}|${broadcastExpiryMs}`;
    if (!forceRepublish && publishedPayloadKeyRef.current === publishKey) {
      return canonicalUrl;
    }

    const requestId = ++sharePublishRequestIdRef.current;
    setIsPublishingShare(true);
    try {
      const { shareUrl, token: publishedToken } = await publishSharePayload({
        type: active.type,
        token: active.token,
        dataUrl: active.dataUrl,
        file: active.file,
        meta: active.meta,
        text: active.text,
        expiresIn: broadcastExpiryMs > 0 ? broadcastExpiryMs : undefined,
        senderName: userProfile?.username || user?.displayName || user?.name || 'SoundLink User',
      });
      if (sharePublishRequestIdRef.current === requestId) {
        publishedPayloadKeyRef.current = publishKey;
        setGeneratedShareUrl(shareUrl);
        setLastSharedToken(publishedToken);
      }
      return shareUrl;
    } catch (e) {
      console.error('Failed to publish share payload', e);
      return canonicalUrl;
    } finally {
      if (sharePublishRequestIdRef.current === requestId) {
        setIsPublishingShare(false);
      }
    }
  };

  // Sync media to Google Drive
  const handleSyncToGoogleDrive = async () => {
    if (!realVideoDataUrl && !realImageDataUrl && !realAudioDataUrl) {
      setLiveHex('NOTICE: Please select a photo, video, or audio file first before syncing to Google Drive.');
      return;
    }
    setIsUploadingToDrive(true);
    try {
      let file: File | Blob | undefined;
      let fileName = 'SoundLink_Media';
      let mimeType = 'video/mp4';

      if (sendMode === 'video' && videoAcousticToken) {
        const local = retrieveVideoLocally(videoAcousticToken);
        file = local?.file || await fetch(realVideoDataUrl!).then(r => r.blob());
        fileName = realVideoMeta?.name || 'video.mp4';
        mimeType = realVideoMeta?.mimeType || 'video/mp4';
      } else if (sendMode === 'image' && imageAcousticToken) {
        const local = retrieveImageLocally(imageAcousticToken);
        file = local?.file || await fetch(realImageDataUrl!).then(r => r.blob());
        fileName = realImageMeta?.name || 'image.png';
        mimeType = realImageMeta?.mimeType || 'image/png';
      } else if (sendMode === 'audio' && audioAcousticToken) {
        const local = retrieveAudioLocally(audioAcousticToken);
        file = local?.file || await fetch(realAudioDataUrl!).then(r => r.blob());
        fileName = realAudioMeta?.name || 'audio.mp3';
        mimeType = realAudioMeta?.mimeType || 'audio/mp3';
      }

      if (!file) {
        throw new Error('No media file found to upload.');
      }

      const res = await uploadFileToGoogleDrive(file, fileName, mimeType);
      setGoogleDriveLink(res.webViewLink || null);
      setLiveHex(`GOOGLE_DRIVE_SYNC_SUCCESS: Uploaded ${fileName} to Google Drive! (${res.id})`);
    } catch (err: any) {
      console.error('Google Drive sync error:', err);
      setLiveHex('GOOGLE_DRIVE_SYNC_ERROR: ' + (err.message || err));
    } finally {
      setIsUploadingToDrive(false);
    }
  };

  // Listen Tab: Play acoustic sound wave for link-received payload
  const handlePlayLinkAcousticSound = async () => {
    if (!linkReceivedPayload || isPlayingLinkSound) return;
    setIsPlayingLinkSound(true);
    setLinkSoundProgress(0);

    try {
      const tokenOrText =
        linkReceivedPayload.type === 'text'
          ? linkReceivedPayload.text || 'text'
          : linkReceivedPayload.token || 'SL-LINK';

      await playAcousticSoundForPayload(
        linkReceivedPayload.type,
        tokenOrText,
        (progress) => setLinkSoundProgress(progress),
        receiveCanvasRef.current,
        (analysis) => setAudioAnalysis(analysis)
      );
    } catch (e) {
      console.error('Failed to play acoustic sound wave', e);
    } finally {
      setIsPlayingLinkSound(false);
      setLinkSoundProgress(0);
      setAudioAnalysis({ overall: 0, bass: 0, mid: 0, treble: 0 });
    }
  };

  // Listen Tab: Manual Paste & Decode (supports Live Links, Acoustic Tokens, and Secret Emojis!)
  const handleManualPasteAndDecode = async (rawInput: string) => {
    setIsManualDecoding(true);
    setReceiveError(null);
    try {
      // 1. Check if the pasted input is a Secret Emoji containing a hidden message
      const emojiDecoded = decodeSecretFromEmoji(rawInput);
      if (emojiDecoded.hasSecret && emojiDecoded.secretMessage) {
        const emojiPayload: DecodedPayload = {
          id: Date.now().toString(),
          type: 'text',
          text: `${emojiDecoded.visibleEmoji || '🔥'} Secret Emoji Unlocked: ${emojiDecoded.secretMessage}`,
          time: new Date().toLocaleTimeString(),
          source: 'link',
          token: 'EMOJI-SECRET',
        };
        setLinkReceivedPayload(emojiPayload);
        setReceivedMessages((prev) => [emojiPayload, ...prev]);
        setLiveHex(`SECRET_EMOJI_UNLOCKED: Hidden message extracted from ${emojiDecoded.visibleEmoji}!`);
        return;
      }

      // Check cloud fallback for single emoji pasted without zero-width chars
      if (rawInput.trim().length <= 14 && !rawInput.includes('http') && !rawInput.includes('-')) {
        const cloudSecret = await fetchCloudEmojiSecret(rawInput.trim());
        if (cloudSecret) {
          const emojiPayload: DecodedPayload = {
            id: Date.now().toString(),
            type: 'text',
            text: `${rawInput.trim()} Secret Emoji Unlocked: ${cloudSecret}`,
            time: new Date().toLocaleTimeString(),
            source: 'link',
            token: 'EMOJI-CLOUD',
          };
          setLinkReceivedPayload(emojiPayload);
          setReceivedMessages((prev) => [emojiPayload, ...prev]);
          setLiveHex(`SECRET_EMOJI_UNLOCKED: Cloud secret extracted from ${rawInput.trim()}!`);
          return;
        }
      }

      const parsedInput = parseShareLinkInput(rawInput);
      if (!parsedInput?.token) {
        throw new Error('Please paste a valid SoundLink share URL or acoustic token.');
      }

      const { token, typeHint, textHint } = parsedInput;

      setLiveHex(`MANUAL_PASTE: Processing live token [#${token}]...`);
      const payload = await fetchSharedPayload(token, typeHint, textHint);
      if (payload) {
        setLinkReceivedPayload(payload);
        setReceivedMessages((prev) => {
          const filtered = prev.filter((p) => p.token !== token);
          return [payload, ...filtered];
        });
        setLiveHex(`PASTED_AND_DECODED: Token [#${token}] - ${payload.type.toUpperCase()} received!`);
      } else {
        throw new Error(`Payload for token "${token}" was not found or has expired.`);
      }
    } finally {
      setIsManualDecoding(false);
    }
  };

  // Handle Real Audio Upload (Instant)
  const handleRealAudioUpload = (e: React.ChangeEvent<HTMLInputElement> | DragEvent | File) => {
    let file: File | undefined;
    let targetInput: HTMLInputElement | null = null;
    if (e instanceof File) {
      file = e;
    } else if ('dataTransfer' in e && e.dataTransfer?.files?.[0]) {
      file = e.dataTransfer.files[0];
    } else if ('target' in e && e.target && (e.target as HTMLInputElement).files?.[0]) {
      targetInput = e.target as HTMLInputElement;
      file = targetInput.files![0];
    }

    if (!file) return;

    if (targetInput) {
      targetInput.value = '';
    }

    setRealImageDataUrl(null);
    setRealVideoDataUrl(null);
    
    const dataUrl = URL.createObjectURL(file);
    const meta: AudioMetadata = {
      name: file.name,
      size: file.size,
      mimeType: file.type || 'audio/mp3',
    };

    const token = createPayloadToken('audio');
    storeAudioLocally(token, dataUrl, meta, file);

    publishedPayloadKeyRef.current = '';
    setSendMode('audio');
    setRealAudioDataUrl(dataUrl);
    setRealAudioMeta(meta);
    setAudioAcousticToken(token);
    setGeneratedShareUrl(buildShareUrl(token));
    setLastSharedToken(token);
  };

  // Handle Real Video Upload (Instant)
  const handleRealVideoUpload = (e: React.ChangeEvent<HTMLInputElement> | DragEvent | File) => {
    let file: File | undefined;
    let targetInput: HTMLInputElement | null = null;
    if (e instanceof File) {
      file = e;
    } else if ('dataTransfer' in e && e.dataTransfer?.files?.[0]) {
      file = e.dataTransfer.files[0];
    } else if ('target' in e && e.target && (e.target as HTMLInputElement).files?.[0]) {
      targetInput = e.target as HTMLInputElement;
      file = targetInput.files![0];
    }

    if (!file) return;

    if (targetInput) {
      targetInput.value = '';
    }

    setRealImageDataUrl(null);
    setRealAudioDataUrl(null);

    const dataUrl = URL.createObjectURL(file);
    const meta: VideoMetadata = {
      name: file.name,
      size: file.size,
      mimeType: file.type || 'video/mp4',
    };

    const token = createPayloadToken('video');
    storeVideoLocally(token, dataUrl, meta, file);

    publishedPayloadKeyRef.current = '';
    setSendMode('video');
    setRealVideoDataUrl(dataUrl);
    setRealVideoMeta(meta);
    setVideoAcousticToken(token);
    setGeneratedShareUrl(buildShareUrl(token));
    setLastSharedToken(token);
  };

  // Handle Real Photo Upload (Instant)
  const handleRealPhotoUpload = (e: React.ChangeEvent<HTMLInputElement> | DragEvent | File) => {
    let file: File | undefined;
    let targetInput: HTMLInputElement | null = null;
    if (e instanceof File) {
      file = e;
    } else if ('dataTransfer' in e && e.dataTransfer?.files?.[0]) {
      file = e.dataTransfer.files[0];
    } else if ('target' in e && e.target && (e.target as HTMLInputElement).files?.[0]) {
      targetInput = e.target as HTMLInputElement;
      file = targetInput.files![0];
    }

    if (!file) return;

    if (targetInput) {
      targetInput.value = '';
    }

    setRealVideoDataUrl(null);
    setRealAudioDataUrl(null);

    const dataUrl = URL.createObjectURL(file);
    const meta: ImageMetadata = {
      name: file.name,
      size: file.size,
      width: 800,
      height: 800,
      mimeType: file.type || 'image/png',
    };

    const token = createPayloadToken('image');
    storeImageLocally(token, dataUrl, meta, file);

    publishedPayloadKeyRef.current = '';
    setSendMode('image');
    setRealImageDataUrl(dataUrl);
    setRealImageMeta(meta);
    setImageAcousticToken(token);
    setGeneratedShareUrl(buildShareUrl(token));
    setLastSharedToken(token);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleRealPhotoUpload(e.dataTransfer.files[0]);
    }
  };

  const playTestSound = async () => {
    if (isTestingSound || isSending || isListening) return;
    setIsTestingSound(true);

    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioContextClass();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.connect(ctx.destination);

      // Acoustic chord test pattern to make photo dance
      const notes = [440, 554, 659, 880, 1108, 880, 659, 440];
      const now = ctx.currentTime;

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.15);

        gain.gain.setValueAtTime(0, now + idx * 0.15);
        gain.gain.linearRampToValueAtTime(0.35, now + idx * 0.15 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.15 + 0.2);

        osc.connect(gain);
        gain.connect(analyser);

        osc.start(now + idx * 0.15);
        osc.stop(now + idx * 0.15 + 0.22);
      });

      let active = true;
      const updateLoop = () => {
        if (!active) return;
        setAudioAnalysis(computeAudioAnalysis(analyser));
        requestAnimationFrame(updateLoop);
      };
      updateLoop();

      await new Promise((r) => setTimeout(r, notes.length * 150 + 250));
      active = false;
      ctx.close();
      setAudioAnalysis({ overall: 0, bass: 0, mid: 0, treble: 0 });
    } catch (e) {
      console.error(e);
    } finally {
      setIsTestingSound(false);
    }
  };

  const startDictation = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setDictationNotice('Speech recognition is not supported in this browser.');
      setTimeout(() => setDictationNotice(''), 4000);
      return;
    }
    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = 'en-US';
      recognition.onstart = () => setIsDictating(true);
      recognition.onresult = (event: any) =>
        setMessage((prev) =>
          prev ? prev + ' ' + event.results[0][0].transcript : event.results[0][0].transcript
        );
      recognition.onerror = () => setIsDictating(false);
      recognition.onend = () => setIsDictating(false);
      recognition.start();
    } catch (err) {
      setIsDictating(false);
      setDictationNotice('Microphone access was denied for voice typing.');
      setTimeout(() => setDictationNotice(''), 4000);
    }
  };

  const getPayloadToBroadcast = (overrideToken?: string): Uint8Array => {
    if (sendMode === 'text') {
      const cleanMsg = message.trim();
      // If text is short ASCII (<= 16 bytes), send raw text; otherwise send the fast token so long/emoji texts decode in ~1.2s with 100% reliability
      const rawBytes = new TextEncoder().encode(cleanMsg);
      if (rawBytes.length <= 16) {
        return rawBytes;
      }
      const token = overrideToken || textAcousticToken || 'TXT-001';
      return new TextEncoder().encode(token);
    } else if (sendMode === 'video') {
      const token = overrideToken || videoAcousticToken || 'VID001';
      return new TextEncoder().encode(token);
    } else if (sendMode === 'audio') {
      const token = overrideToken || audioAcousticToken || 'AUD001';
      return new TextEncoder().encode(token);
    }
    // For real image, encode the acoustic token
    const token = overrideToken || imageAcousticToken || 'IMG001';
    return new TextEncoder().encode(token);
  };

  const isBroadcastDisabled = () =>
    isSending || (sendMode === 'text' ? !message.trim() : sendMode === 'video' ? !realVideoDataUrl : sendMode === 'audio' ? !realAudioDataUrl : !realImageDataUrl);

  const addToSentHistory = (activeToken?: string) => {
    let name = '';
    let previewUrl = '';
    if (sendMode === 'text') name = message.substring(0, 30) + (message.length > 30 ? '...' : '');
    if (sendMode === 'image') { name = realImageMeta?.name || 'Image'; previewUrl = realImageDataUrl || ''; }
    if (sendMode === 'video') { name = realVideoMeta?.name || 'Video'; previewUrl = realVideoDataUrl || ''; }
    if (sendMode === 'audio') { name = realAudioMeta?.name || 'Audio'; previewUrl = realAudioDataUrl || ''; }

    const currentToken =
      activeToken ||
      (sendMode === 'image'
        ? imageAcousticToken
        : sendMode === 'video'
        ? videoAcousticToken
        : sendMode === 'audio'
        ? audioAcousticToken
        : textAcousticToken);

    const newItem: SentHistoryItem = {
      id: Math.random().toString(36).substring(2, 9),
      type: sendMode,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      name,
      previewUrl,
      shareUrl: currentToken ? buildShareUrl(currentToken) : generatedShareUrl || '',
      token: currentToken || '',
    };
    
    setSentHistory(prev => [newItem, ...prev]);
  };

  const handleSend = async () => {
    if (isBroadcastDisabled()) return;

    setIsSending(true);
    setSendProgress(0);

    try {
      // Ensure a consistent canonical token exists before broadcasting sound wave
      let activeToken =
        sendMode === 'text'
          ? createPayloadToken('text', message.trim())
          : sendMode === 'image'
          ? imageAcousticToken
          : sendMode === 'video'
          ? videoAcousticToken
          : audioAcousticToken;

      if (!activeToken) {
        activeToken = createPayloadToken(sendMode);
      }

      if (sendMode === 'image' && imageAcousticToken !== activeToken) setImageAcousticToken(activeToken);
      else if (sendMode === 'video' && videoAcousticToken !== activeToken) setVideoAcousticToken(activeToken);
      else if (sendMode === 'audio' && audioAcousticToken !== activeToken) setAudioAcousticToken(activeToken);
      else if (sendMode === 'text' && textAcousticToken !== activeToken) setTextAcousticToken(activeToken);

      addToSentHistory(activeToken);

      // Launch background share publishing + live frequency signal concurrently so acoustic broadcast starts IMMEDIATELY
      const syncPromise = ensureAndPublishShareLink()
        .then(() =>
          publishLiveAcousticBroadcast({
            token: activeToken,
            type: sendMode,
            text: sendMode === 'text' ? message.trim() : undefined,
            senderName: userProfile?.username || user?.displayName || user?.name || 'SoundLink User',
          })
        )
        .catch((err) => {
          console.warn('Background payload sync warning:', err);
        });

      // Also emit initial live frequency lock signal immediately for instant listener response
      publishLiveAcousticBroadcast({
        token: activeToken,
        type: sendMode,
        text: sendMode === 'text' ? message.trim() : undefined,
        senderName: userProfile?.username || user?.displayName || user?.name || 'SoundLink User',
      }).catch(() => {});

      const { toneDur, pauseDur } = getSpeedTimings(transmissionSpeed);

      await broadcastData(
        sendMode,
        getPayloadToBroadcast(activeToken),
        (progress) => {
          setSendProgress(progress);
        },
        sendCanvasRef.current,
        (analysis) => {
          setAudioAnalysis(analysis);
        },
        toneDur,
        pauseDur
      );

      // Await background sync completion
      await syncPromise;
    } catch (e) {
      console.error(e);
    } finally {
      setIsSending(false);
      setSendProgress(0);
      setAudioAnalysis({ overall: 0, bass: 0, mid: 0, treble: 0 });
    }
  };

  const handleDownload = async () => {
    if (isBroadcastDisabled()) return;

    setIsSending(true);
    try {
      addToSentHistory();
      ensureAndPublishShareLink().catch((err) => console.warn('Background sync warning:', err));

      let mediaPayload;
      if (sendMode === 'image' && realImageDataUrl && realImageMeta) {
        mediaPayload = retrieveImageLocally(imageAcousticToken) || { dataUrl: realImageDataUrl, meta: realImageMeta };
      } else if (sendMode === 'video' && realVideoDataUrl && realVideoMeta) {
        mediaPayload = retrieveVideoLocally(videoAcousticToken) || { dataUrl: realVideoDataUrl, meta: realVideoMeta };
      } else if (sendMode === 'audio' && realAudioDataUrl && realAudioMeta) {
        mediaPayload = retrieveAudioLocally(audioAcousticToken) || { dataUrl: realAudioDataUrl, meta: realAudioMeta };
      }

      const { toneDur, pauseDur } = getSpeedTimings(transmissionSpeed);
      const blob = await generateWavBlob(sendMode, getPayloadToBroadcast(), mediaPayload, toneDur, pauseDur);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `soundlink_${sendMode}_${Date.now()}.wav`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error(e);
    } finally {
      setIsSending(false);
    }
  };

  const handleDecodedPayload = (payload: DecodedPayload) => {
    setLinkReceivedPayload(payload);
    setReceivedMessages((prev) => {
      if (payload.token) {
        const filtered = prev.filter((p) => p.token !== payload.token);
        return [payload, ...filtered];
      }
      if (payload.type === 'text' && payload.text) {
        const filtered = prev.filter((p) => p.text !== payload.text);
        return [payload, ...filtered];
      }
      return [payload, ...prev];
    });
  };

  const [showMicModal, setShowMicModal] = useState(false);
  const toggleListening = async () => {
    if (isListening) {
      if (stopListeningRef.current) {
        stopListeningRef.current();
        stopListeningRef.current = null;
      }
      setIsListening(false);
      setLiveHex('');
      setAudioAnalysis({ overall: 0, bass: 0, mid: 0, treble: 0 });
    } else {
      startMic();
    }
  };

  const startMic = async () => {
    if (stopListeningRef.current) {
      stopListeningRef.current();
      stopListeningRef.current = null;
    }
    setShowMicModal(false);
    setIsListening(true);
    setLiveHex('Awaiting acoustic frequencies (Auto-Listener Live 1000Hz-3100Hz)...');
    setReceiveError('');

    const stopFn = await startListening(
      handleDecodedPayload,
      (hex) => {
        setLiveHex((prev) => {
          if (hex.startsWith('START_OF_MESSAGE')) return 'Incoming Transmission: ';
          if (hex.includes('END_OF_MESSAGE') || hex.includes('ERROR_OR_UNAUTHORIZED')) {
            setTimeout(() => {
              setLiveHex('Awaiting acoustic frequencies (Auto-Listener Live 1000Hz-3100Hz)...');
            }, 3500);
            return hex;
          }
          if (prev.startsWith('Incoming') || prev.startsWith('Awaiting')) {
            return 'Incoming Transmission: ' + prev.replace(/^Incoming Transmission:\s*/, '').replace(/^Awaiting.*$/, '') + ' ' + hex;
          }
          return prev + ' ' + hex;
        });
      },
      (err) => {
        setReceiveError(err);
      },
      receiveCanvasRef.current,
      (analysis) => setAudioAnalysis(analysis)
    );

    if (stopFn) {
      stopListeningRef.current = stopFn;
    } else {
      setIsListening(false);
      setLiveHex('');
    }
  };

  
  const handleDecodeRemoteFile = async (url: string) => {
    setActiveTab('receive');

    // If the URL is a SoundLink Share Link, decode it directly via fetchSharedPayload!
    if (url.includes('listenToken=') || url.includes('token=') || url.includes('share=')) {
      await handleManualPasteAndDecode(url);
      return;
    }
    
    if (stopListeningRef.current) {
      stopListeningRef.current();
      stopListeningRef.current = null;
    }

    setIsListening(true);
    setLiveHex('Downloading audio file...');
    setReceiveError('');

    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const file = new File([blob], "soundlink.wav", { type: blob.type });

      setLiveHex('Analyzing audio file...');
      
      const stopFn = await analyzeAudioFile(
        file,
        handleDecodedPayload,
        (hex) => {
          setLiveHex((prev) => {
            if (hex === 'START_OF_MESSAGE') return 'Incoming Transmission: ';
            if (hex.includes('END_OF_MESSAGE') || hex.includes('ERROR_OR_UNAUTHORIZED')) return hex;
            if (
              prev.includes('Awaiting') ||
              prev.includes('END_') ||
              prev.includes('ERROR') ||
              prev.includes('Analyzing')
            )
              return 'Incoming Transmission: ' + hex;
            return prev + ' ' + hex;
          });
        },
        (err) => {
          setReceiveError(err);
        },
        receiveCanvasRef.current,
        () => {
          setIsListening(false);
          stopListeningRef.current = null;
          setAudioAnalysis({ overall: 0, bass: 0, mid: 0, treble: 0 });
        },
        (analysis) => {
          setAudioAnalysis(analysis);
        }
      );

      if (stopFn) {
        stopListeningRef.current = stopFn;
      }
    } catch (e) {
      setReceiveError('Failed to download audio for translation.');
      setIsListening(false);
      setLiveHex('');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (stopListeningRef.current) {
      stopListeningRef.current();
      stopListeningRef.current = null;
    }

    setIsListening(true);
    setLiveHex('Analyzing audio file...');
    setReceiveError('');

    const stopFn = await analyzeAudioFile(
      file,
      handleDecodedPayload,
      (hex) => {
        setLiveHex((prev) => {
          if (hex === 'START_OF_MESSAGE') return 'Incoming Transmission: ';
          if (hex.includes('END_OF_MESSAGE') || hex.includes('ERROR_OR_UNAUTHORIZED')) return hex;
          if (
            prev.includes('Awaiting') ||
            prev.includes('END_') ||
            prev.includes('ERROR') ||
            prev.includes('Analyzing')
          )
            return 'Incoming Transmission: ' + hex;
          return prev + ' ' + hex;
        });
      },
      (err) => {
        setReceiveError(err);
      },
      receiveCanvasRef.current,
      () => {
        setIsListening(false);
        stopListeningRef.current = null;
        setAudioAnalysis({ overall: 0, bass: 0, mid: 0, treble: 0 });
      },
      (analysis) => {
        setAudioAnalysis(analysis);
      }
    );

    if (stopFn) {
      stopListeningRef.current = stopFn;
    } else {
      setIsListening(false);
    }

    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  if (authLoading) {
    return (
      <div className="relative min-h-screen bg-black text-zinc-100 flex flex-col items-center justify-center p-6 overflow-hidden">
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
          <div className="liquid-orb liquid-orb-emerald w-80 h-80 top-[25%] left-[30%] opacity-25 animate-pulse" />
        </div>
        <div className="relative z-10 flex flex-col items-center gap-4 text-center max-w-sm">
          <div className="relative">
            <div className="w-16 h-16 rounded-2xl bg-zinc-900 border border-emerald-500/40 flex items-center justify-center shadow-lg shadow-emerald-500/10">
              <Activity className="w-8 h-8 text-emerald-400 animate-pulse" />
            </div>
            <div className="absolute -inset-2 rounded-2xl border border-emerald-500/20 animate-ping pointer-events-none" />
          </div>
          <div className="space-y-1">
            <h2 className="text-xl font-bold tracking-tight text-white">SoundLink</h2>
            <p className="text-xs text-zinc-400">Verifying secure permanent session...</p>
          </div>
          <div className="w-5 h-5 border-2 border-emerald-500/30 border-t-emerald-400 rounded-full animate-spin mt-2" />
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-screen h-[100dvh] bg-[#09090b] text-zinc-100 flex flex-col font-sans selection:bg-emerald-500/30 overflow-hidden">
      {/* Subtle modern ambient background */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0 opacity-40">
        <div className="absolute top-[-10%] left-[20%] w-[500px] h-[500px] bg-emerald-500/10 rounded-full blur-[140px]" />
        <div className="absolute bottom-[-10%] right-[20%] w-[500px] h-[500px] bg-cyan-500/10 rounded-full blur-[140px]" />
      </div>

      <div className="relative z-10 w-full h-full flex flex-col overflow-hidden bg-zinc-950/70 backdrop-blur-xl">
        
        {/* Header - Barra superior com efeito expo-glass */}
        <div className="p-3 sm:p-4 border-b border-white/10 expo-glass-bar flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 w-full sm:w-auto justify-between sm:justify-start">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              {activeTab !== 'send' && (
                <button
                  onClick={handleGlobalBack}
                  className="p-2 rounded-xl expo-glass-button text-zinc-200 hover:text-white border border-emerald-500/30 hover:border-emerald-500/60 flex items-center gap-1.5 text-xs font-bold transition-all active:scale-95 shrink-0 cursor-pointer"
                  title="Go Back"
                >
                  <ArrowLeft className="w-4 h-4 text-emerald-400" />
                  <span className="hidden xs:inline">Back</span>
                </button>
              )}
              <div
                onClick={() => handleNavigateTab('send')}
                className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400 shadow-inner shrink-0 cursor-pointer hover:bg-emerald-500/20 transition-all"
                title="SoundLink Home"
              >
                <Activity className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                  <h1
                    onClick={() => handleNavigateTab('send')}
                    className="text-base sm:text-xl font-bold tracking-tight text-white whitespace-nowrap cursor-pointer"
                  >
                    SoundLink
                  </h1>
                  <span className="text-emerald-400 font-bold text-[9px] sm:text-[10px] px-2 py-0.5 bg-emerald-500/15 rounded-full border border-emerald-500/30 tracking-wide uppercase whitespace-nowrap">
                    Real Image & Audio
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-zinc-400 mt-0.5 hidden sm:block whitespace-normal leading-tight">
                  Transmit real high-resolution photos & messages via acoustic sound waves
                </p>
              </div>
            </div>
            
            <div className="flex sm:hidden items-center gap-1.5 shrink-0">
              <PWAInstallButton />
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-1.5 sm:gap-2 flex-wrap shrink-0 w-full sm:w-auto">
            <div className="hidden lg:flex items-center gap-1.5 text-xs text-zinc-400 bg-zinc-950 px-3 py-1.5 rounded-full border border-zinc-800 whitespace-nowrap">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              <span>Sound Motion Enabled</span>
            </div>
            
            {user ? (
              <div className={`flex items-center gap-1.5 sm:gap-2 px-2 sm:px-2.5 py-1 rounded-full border ${isDeveloperUser(user?.email, user?.username, userProfile) ? 'bg-amber-950/40 border-amber-500/50 shadow-sm shadow-amber-500/20' : 'bg-zinc-900 border-zinc-700'}`}>
                <div className="relative shrink-0">
                  <img 
                    src={userProfile?.photoURL || user.picture || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user?.username || user?.name || 'user'}`} 
                    alt="Profile" 
                    className={`w-6 h-6 rounded-full cursor-pointer hover:opacity-80 object-cover ${isDeveloperUser(user?.email, user?.username, userProfile) ? 'ring-1 ring-amber-400' : ''}`} 
                    onClick={() => setShowProfileSetup(true)}
                    title="Edit Profile"
                  />
                  {isDeveloperUser(user?.email, user?.username, userProfile) && (
                    <span className="absolute -bottom-1 -right-1 w-3 h-3 rounded-full bg-amber-400 flex items-center justify-center text-[7px] text-black font-extrabold">
                      ★
                    </span>
                  )}
                </div>
                <div 
                  className="flex items-center gap-1 sm:gap-1.5 cursor-pointer hover:text-white"
                  onClick={() => setShowProfileSetup(true)}
                  title="Edit Profile"
                >
                  <span className="text-xs text-zinc-300 font-medium max-w-[100px] sm:max-w-[150px] truncate">
                    {userProfile?.username ? '@'+userProfile.username : user.name}
                  </span>
                  {isDeveloperUser(user?.email, user?.username, userProfile) && (
                    <span className="text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-500/30 to-yellow-500/30 text-amber-400 border border-amber-500/50 uppercase tracking-wider whitespace-nowrap">
                      Developer
                    </span>
                  )}
                </div>
                <button
                  onClick={() => {
                    handleLogout();
                  }}
                  className="text-xs text-zinc-400 hover:text-white px-1 sm:px-1.5 transition-colors whitespace-nowrap"
                >
                  Logout
                </button>
              </div>
            ) : (
              <div className="overflow-hidden rounded-md h-[34px] flex items-center justify-center">
                <button onClick={() => setShowCustomLoginModal(true)} className="flex items-center gap-2 bg-emerald-600 text-white px-3 py-1.5 rounded-lg font-medium hover:bg-emerald-500 transition-colors border border-emerald-500 text-xs whitespace-nowrap shadow-md">
                  <KeyRound className="w-3.5 h-3.5" />
                  Login / Register
                </button>
              </div>
            )}
            
            {/* Direct Developer Panel Button for instant full access across all devices */}
            {isDeveloperUser(user?.email, user?.username, userProfile) && (
              <button
                onClick={() => setShowDevPanel(true)}
                className="px-2 sm:px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-500/20 to-yellow-500/20 hover:from-amber-500/30 hover:to-yellow-500/30 border border-amber-500/40 text-amber-300 text-xs font-bold flex items-center gap-1.5 transition-all shadow-md active:scale-95 shrink-0 cursor-pointer"
                title="Open Developer Control Panel"
              >
                <Crown className="w-3.5 h-3.5 text-amber-400" />
                <span className="whitespace-nowrap">Developer</span>
              </button>
            )}
            


            <a
              href={TELEGRAM_CHANNEL_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/35 text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 shrink-0"
              title="Join Official SoundLink Telegram Channel"
            >
              <Send className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden md:inline whitespace-nowrap">Telegram</span>
            </a>

            <a
              href={INSTAGRAM_PROFILE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl bg-pink-500/15 hover:bg-pink-500/25 text-pink-300 border border-pink-500/35 text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 shrink-0"
              title="Follow Official Creator on Instagram (@shivansh10120)"
            >
              <Sparkles className="w-3.5 h-3.5 text-pink-400" />
              <span className="hidden md:inline whitespace-nowrap">Instagram</span>
            </a>

            <button
              onClick={() => setShowStorageManager(true)}
              className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-700/60 text-xs font-medium flex items-center gap-1.5 transition-colors active:scale-95 shrink-0 cursor-pointer"
              title="Manage Cloud Storage & Uploads"
            >
              <HardDrive className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden sm:inline whitespace-nowrap">Storage</span>
            </button>

            <button
              onClick={() => setShowThemeModal(prev => !prev)}
              className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-700/60 text-xs font-medium flex items-center gap-1.5 transition-colors active:scale-95 shrink-0 cursor-pointer"
              title="Change App Theme"
            >
              <Palette className={`w-3.5 h-3.5 ${activeAppTheme.iconColor}`} />
              <span className="hidden sm:inline whitespace-nowrap">Theme</span>
            </button>

            {notifPermission !== 'granted' && (
              <button
                onClick={handleEnableNotifications}
                className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-xs font-medium flex items-center gap-1.5 transition-colors active:scale-95 shrink-0 cursor-pointer"
                title="Enable Push Notifications & Incoming Calls"
              >
                <Bell className="w-3.5 h-3.5 animate-pulse text-emerald-400" />
                <span className="hidden sm:inline whitespace-nowrap">Notifications</span>
              </button>
            )}
            
            <div className="hidden sm:block">
              <PWAInstallButton />
            </div>
          </div>
        </div>

        {/* Full-Width Navigation Tabs - All Tabs Always Visible */}
        <div className="w-full px-3 sm:px-6 pt-2.5 pb-1 shrink-0">
          <div className="max-w-5xl mx-auto w-full">
            <ExpoGlassBar className="flex p-1.5 rounded-2xl gap-1.5 w-full">
              <ExpoGlassButton
                active={activeTab === 'send'}
                onClick={() => handleNavigateTab('send')}
                className="flex-1 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold rounded-xl"
              >
                <Send className="w-4 h-4" />
                <span>Broadcast (Send)</span>
              </ExpoGlassButton>
              <ExpoGlassButton
                active={activeTab === 'receive'}
                onClick={() => handleNavigateTab('receive')}
                className="flex-1 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold rounded-xl"
              >
                <RadioReceiver className="w-4 h-4" />
                <span>Listen (Receive)</span>
              </ExpoGlassButton>
              <ExpoGlassButton
                active={activeTab === 'social'}
                onClick={() => handleNavigateTab('social')}
                className="flex-1 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold rounded-xl"
              >
                <Users className="w-4 h-4" />
                <span>Chat & Calls</span>
              </ExpoGlassButton>
            </ExpoGlassBar>
          </div>
        </div>

        {showProfileSetup && user && (
          <ProfileSetup 
            user={user} 
            existingProfile={userProfile} 
            onComplete={(updatedProfile) => { if (updatedProfile) setUserProfile({...userProfile, ...updatedProfile}); setShowProfileSetup(false); }} 
            onClose={() => {
              localStorage.setItem('profile_setup_dismissed_' + user.uid, 'true');
              setShowProfileSetup(false);
            }}
          />
        )}
        
        {/* Content Body - Edge-to-Edge Full Responsive Space */}
        <div className="px-3 sm:px-6 pb-3 pt-2 flex-1 overflow-hidden flex flex-col min-h-0 w-full">
          
          {activeTab === 'social' ? (
            <div className="flex-1 animate-in fade-in duration-200 flex flex-col h-full min-h-0 w-full max-w-5xl mx-auto">
              {user ? (
                <SocialTab
                  user={user}
                  userProfile={
                    userProfile || {
                      uid: user.uid,
                      username: user.username || user.name?.toLowerCase()?.replace(/[^a-z0-9_]/g, '') || 'user',
                      displayName: user.name || 'SoundLink User',
                      email: user.email,
                      photoURL: user.picture,
                    }
                  }
                  onDecodeRequest={handleDecodeRemoteFile}
                  onStartCall={handleStartCallFromSocial}
                  onBackToHome={() => handleNavigateTab('send')}
                />
              ) : (
                <div className="flex flex-col h-full w-full bg-zinc-900/60 backdrop-blur-md rounded-2xl border border-white/10 p-6 items-center justify-center text-center gap-4 shadow-2xl">
                  <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shadow-lg">
                    <Users className="w-8 h-8" />
                  </div>
                  <div className="space-y-1.5 max-w-md">
                    <h2 className="text-lg sm:text-xl font-bold text-white">SoundLink Messenger & HD Calls</h2>
                    <p className="text-xs sm:text-sm text-zinc-400">
                      Sign in or create a free account to chat with friends, share acoustic files, and make encrypted HD voice & video calls.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-3 mt-2">
                    <button
                      onClick={() => handleNavigateTab('send')}
                      className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Back to Broadcast</span>
                    </button>
                    <button
                      onClick={() => setShowCustomLoginModal(true)}
                      className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-zinc-950 font-bold text-xs flex items-center gap-2 shadow-lg shadow-emerald-500/20 transition-all active:scale-95 cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4" />
                      <span>Login / Create Account</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : activeTab === 'send' ? (
            <div className="max-w-5xl mx-auto w-full flex-1 min-h-0 space-y-5 animate-in fade-in duration-200 pb-10 overflow-y-auto pr-1 sm:pr-2">
              
              {/* Broadcast Mode Toggle */}
              <div className="flex flex-wrap gap-2 p-1.5 expo-glass-bar rounded-2xl border border-white/10 shadow-lg">
                <button
                  onClick={() => { setShowEmojiVault(false); setSendMode('image'); }}
                  className={`flex-1 min-w-[110px] py-2.5 text-xs font-semibold rounded-xl flex items-center justify-center gap-2 transition-all duration-300 relative overflow-hidden active:scale-95 cursor-pointer ${
                    !showEmojiVault && sendMode === 'image'
                      ? 'bg-emerald-500/25 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.3)] border border-emerald-500/50'
                      : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60'
                  }`}
                >
                  {!showEmojiVault && sendMode === 'image' && <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-emerald-400/50 to-transparent" />}
                  <ImageIcon className="w-4 h-4 text-emerald-400" /> Photo Payload
                </button>
                <button
                  onClick={() => { setShowEmojiVault(false); setSendMode('video'); }}
                  className={`flex-1 min-w-[110px] py-2.5 text-xs font-semibold rounded-xl flex items-center justify-center gap-2 transition-all duration-300 relative overflow-hidden active:scale-95 cursor-pointer ${
                    !showEmojiVault && sendMode === 'video'
                      ? 'bg-emerald-500/25 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.3)] border border-emerald-500/50'
                      : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60'
                  }`}
                >
                  {!showEmojiVault && sendMode === 'video' && <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-emerald-400/50 to-transparent" />}
                  <VideoIcon className="w-4 h-4 text-emerald-400" /> Video Payload
                </button>
                <button
                  onClick={() => { setShowEmojiVault(false); setSendMode('audio'); }}
                  className={`flex-1 min-w-[110px] py-2.5 text-xs font-semibold rounded-xl flex items-center justify-center gap-2 transition-all duration-300 relative overflow-hidden active:scale-95 cursor-pointer ${
                    !showEmojiVault && sendMode === 'audio'
                      ? 'bg-emerald-500/25 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.3)] border border-emerald-500/50'
                      : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60'
                  }`}
                >
                  {!showEmojiVault && sendMode === 'audio' && <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-emerald-400/50 to-transparent" />}
                  <Music className="w-4 h-4 text-emerald-400" /> Audio Payload
                </button>
                <button
                  onClick={() => { setShowEmojiVault(false); setSendMode('text'); }}
                  className={`flex-1 min-w-[110px] py-2.5 text-xs font-semibold rounded-xl flex items-center justify-center gap-2 transition-all duration-300 relative overflow-hidden active:scale-95 cursor-pointer ${
                    !showEmojiVault && sendMode === 'text'
                      ? 'bg-emerald-500/25 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.3)] border border-emerald-500/50'
                      : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60'
                  }`}
                >
                  {!showEmojiVault && sendMode === 'text' && <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-emerald-400/50 to-transparent" />}
                  <Keyboard className="w-4 h-4 text-emerald-400" /> Text Payload
                </button>
                <button
                  onClick={() => setShowEmojiVault(true)}
                  className={`flex-1 min-w-[130px] py-2.5 text-xs font-bold rounded-xl flex items-center justify-center gap-2 transition-all duration-300 relative overflow-hidden active:scale-95 cursor-pointer ${
                    showEmojiVault
                      ? 'bg-gradient-to-r from-amber-500/30 to-emerald-500/30 text-amber-300 shadow-[0_0_20px_rgba(245,158,11,0.3)] border border-amber-500/50'
                      : 'text-amber-300/80 hover:text-amber-200 hover:bg-amber-500/10 border border-amber-500/20'
                  }`}
                >
                  {showEmojiVault && <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-amber-400/60 to-transparent" />}
                  <Lock className="w-4 h-4 text-amber-400" /> Emoji Secret
                </button>
              </div>

              {showEmojiVault && (
                <EmojiSecretStudio
                  senderName={userProfile?.username || user?.name || 'SoundLink User'}
                  activeShareUrl={generatedShareUrl || undefined}
                  onBroadcastSecretEmoji={(encodedEmoji, secretMsg) => {
                    setShowEmojiVault(false);
                    setSendMode('text');
                    setMessage(encodedEmoji);
                    setLiveHex(`EMOJI_SECRET_READY: Secret locked inside emoji (${secretMsg.length} chars)`);
                  }}
                />
              )}

              {/* Payload Renderers */}
              {sendMode === 'image' ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-medium text-zinc-300 flex items-center gap-2">
                      <span>Original Photo</span>
                      <span className="text-[11px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                        100% Real Quality
                      </span>
                      <select
                        value={broadcastExpiryMs}
                        onChange={(e) => setBroadcastExpiryMs(Number(e.target.value))}
                        className="bg-zinc-800/80 text-zinc-300 text-[10px] rounded-lg px-2 py-1 border border-zinc-700 outline-none focus:border-emerald-500/50 ml-2"
                        title="Auto-delete timer"
                      >
                        <option value={0}>Keep</option>
                        <option value={60000}>1 Min</option>
                        <option value={3600000}>1 Hour</option>
                        <option value={86400000}>24 Hours</option>
                      </select>
                    </label>

                    {realImageDataUrl && (
                      <button
                        onClick={() => imageUploadRef.current?.click()}
                        className="text-xs text-emerald-400 hover:text-emerald-300 font-medium"
                      >
                        Change Photo
                      </button>
                    )}
                  </div>

                  {realImageDataUrl ? (
                    <AudioReactiveImage
                      src={realImageDataUrl}
                      metadata={realImageMeta || undefined}
                      isPlayingSound={isSending}
                      audioAnalysis={audioAnalysis}
                      motionMode={motionMode}
                      onMotionModeChange={setMotionMode}
                      onClear={() => {
                        setRealImageDataUrl(null);
                        setRealImageMeta(null);
                        setImageAcousticToken('');
                      }}
                      onTestSound={playTestSound}
                      isTestingSound={isTestingSound}
                    />
                  ) : (
                    <div
                      onDragOver={handleDragOver}
                      onDrop={handleDrop}
                      onClick={() => imageUploadRef.current?.click()}
                      className="w-full h-56 bg-zinc-950/70 border-2 border-dashed border-zinc-700/80 hover:border-emerald-500/70 rounded-2xl flex flex-col items-center justify-center gap-3 cursor-pointer transition-all hover:bg-zinc-950 group"
                    >
                      <div className="w-14 h-14 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-400 group-hover:text-emerald-400 group-hover:scale-105 transition-all shadow-lg">
                        <Upload className="w-6 h-6" />
                      </div>
                      <div className="text-center px-4">
                        <p className="text-sm font-semibold text-zinc-200 group-hover:text-white">
                          Click to upload your real photo
                        </p>
                        <p className="text-xs text-zinc-400 mt-1">
                          Drag and drop JPG, PNG, WebP or click here
                        </p>
                        <p className="text-[11px] text-emerald-400/90 font-medium mt-1">
                          Preserves full colors & clarity — with audio-reactive sound motion!
                        </p>
                      </div>
                    </div>
                  )}

                  <input
                    type="file"
                    ref={imageUploadRef}
                    onChange={handleRealPhotoUpload}
                    accept="image/*,.jpg,.jpeg,.png,.webp,.gif"
                    className="hidden"
                  />
                </div>
              ) : sendMode === 'video' ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-medium text-zinc-300 flex items-center gap-2">
                      <span>Original Video</span>
                      <span className="text-[11px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                        Fast Real Video (MP4/WebM)
                      </span>
                    </label>

                    {realVideoDataUrl && (
                      <button
                        onClick={() => videoUploadRef.current?.click()}
                        className="text-xs text-emerald-400 hover:text-emerald-300 font-medium"
                      >
                        Change Video
                      </button>
                    )}
                  </div>

                  {realVideoDataUrl ? (
                    <div className="relative w-full rounded-2xl overflow-hidden border-2 border-emerald-500/30 bg-zinc-950 flex flex-col">
                      <video 
                        src={realVideoDataUrl} 
                        controls 
                        className={`w-full max-h-64 object-contain transition-all ${isSending ? 'opacity-80 scale-[0.98]' : ''}`}
                      />
                      <div className="absolute top-2 right-2 flex flex-col gap-2">
                        <button
                          onClick={() => {
                            setRealVideoDataUrl(null);
                            setRealVideoMeta(null);
                            setVideoAcousticToken('');
                          }}
                          className="bg-black/60 hover:bg-red-500/80 text-white p-2 rounded-full backdrop-blur-md transition-colors"
                        >
                          <AlertCircle className="w-4 h-4" />
                        </button>
                      </div>
                      {isSending && (
                        <div className="absolute inset-0 pointer-events-none ring-4 ring-emerald-400/50 rounded-2xl animate-pulse" />
                      )}
                    </div>
                  ) : (
                    <div
                      onDragOver={handleDragOver}
                      onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files[0]) handleRealVideoUpload(e.dataTransfer.files[0]); }}
                      onClick={() => videoUploadRef.current?.click()}
                      className="w-full h-56 bg-zinc-950/70 border-2 border-dashed border-zinc-700/80 hover:border-emerald-500/70 rounded-2xl flex flex-col items-center justify-center gap-3 cursor-pointer transition-all hover:bg-zinc-950 group"
                    >
                      <div className="w-14 h-14 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-400 group-hover:text-emerald-400 group-hover:scale-105 transition-all shadow-lg">
                        <Upload className="w-6 h-6" />
                      </div>
                      <div className="text-center px-4">
                        <p className="text-sm font-semibold text-zinc-200 group-hover:text-white">
                          Click to upload a video
                        </p>
                        <p className="text-xs text-zinc-400 mt-1">
                          Drag and drop MP4, WebM or click here
                        </p>
                        <p className="text-[11px] text-emerald-400/90 font-medium mt-1">
                          Acoustically transmits instantly over speakers!
                        </p>
                      </div>
                    </div>
                  )}

                  <input
                    type="file"
                    ref={videoUploadRef}
                    onChange={handleRealVideoUpload}
                    accept="video/*,.mp4,.webm,.mov,.m4v,.3gp,.avi"
                    className="hidden"
                  />
                </div>
              ) : sendMode === 'audio' ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-medium text-zinc-300 flex items-center gap-2">
                      <span>Original Audio</span>
                      <span className="text-[11px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                        Fast Real Audio (MP3/WAV)
                      </span>
                    </label>

                    {realAudioDataUrl && (
                      <button
                        onClick={() => audioUploadRef.current?.click()}
                        className="text-xs text-emerald-400 hover:text-emerald-300 font-medium"
                      >
                        Change Audio
                      </button>
                    )}
                  </div>

                  {realAudioDataUrl ? (
                    <div className="relative w-full rounded-2xl overflow-hidden border-2 border-emerald-500/30 bg-zinc-950 flex flex-col p-6 items-center gap-4">
                      <div className="w-16 h-16 bg-emerald-500/10 rounded-full flex items-center justify-center animate-pulse">
                        <Music className="w-8 h-8 text-emerald-400" />
                      </div>
                      <audio 
                        src={realAudioDataUrl} 
                        controls 
                        className={`w-full transition-all ${isSending ? 'opacity-80 scale-[0.98]' : ''}`}
                      />
                      <div className="absolute top-2 right-2 flex flex-col gap-2">
                        <button
                          onClick={() => {
                            setRealAudioDataUrl(null);
                            setRealAudioMeta(null);
                            setAudioAcousticToken('');
                          }}
                          className="bg-zinc-800/80 hover:bg-red-500/80 text-white p-2 rounded-full backdrop-blur-md transition-colors"
                        >
                          <AlertCircle className="w-4 h-4" />
                        </button>
                      </div>
                      {isSending && (
                        <div className="absolute inset-0 pointer-events-none ring-4 ring-emerald-400/50 rounded-2xl animate-pulse" />
                      )}
                    </div>
                  ) : (
                    <div
                      onDragOver={handleDragOver}
                      onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files[0]) handleRealAudioUpload(e.dataTransfer.files[0]); }}
                      onClick={() => audioUploadRef.current?.click()}
                      className="w-full h-56 bg-zinc-950/70 border-2 border-dashed border-zinc-700/80 hover:border-emerald-500/70 rounded-2xl flex flex-col items-center justify-center gap-3 cursor-pointer transition-all hover:bg-zinc-950 group"
                    >
                      <div className="w-14 h-14 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-400 group-hover:text-emerald-400 group-hover:scale-105 transition-all shadow-lg">
                        <Upload className="w-6 h-6" />
                      </div>
                      <div className="text-center px-4">
                        <p className="text-sm font-semibold text-zinc-200 group-hover:text-white">
                          Click to upload audio
                        </p>
                        <p className="text-xs text-zinc-400 mt-1">
                          Drag and drop MP3, WAV or click here
                        </p>
                        <p className="text-[11px] text-emerald-400/90 font-medium mt-1">
                          Acoustically transmits instantly over speakers!
                        </p>
                      </div>
                    </div>
                  )}

                  <input
                    type="file"
                    ref={audioUploadRef}
                    onChange={handleRealAudioUpload}
                    accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg"
                    className="hidden"
                  />
                </div>
              ) : (
                /* Text Mode */
                <div className="space-y-2 relative">
                  <div className="flex justify-between items-end mb-1">
                    <label className="text-sm font-medium text-zinc-300">Message to Broadcast</label>
                    <div className="flex items-center gap-2">
                      <select
                      value={broadcastExpiryMs}
                      onChange={(e) => setBroadcastExpiryMs(Number(e.target.value))}
                      className="bg-zinc-800/80 text-zinc-300 text-[10px] rounded-lg px-2 py-1 border border-zinc-700 outline-none focus:border-emerald-500/50"
                      title="Auto-delete timer"
                    >
                      <option value={0}>Keep</option>
                      <option value={60000}>1 Min</option>
                      <option value={3600000}>1 Hour</option>
                      <option value={86400000}>24 Hours</option>
                    </select>
                      <button
                      onClick={startDictation}
                      disabled={isDictating || isSending}
                      className={`flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg transition-colors ${
                        isDictating
                          ? 'bg-red-500/20 text-red-400 animate-pulse border border-red-500/30'
                          : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-white border border-zinc-700/60'
                      }`}
                    >
                      <MicIcon className="w-3.5 h-3.5" />
                      {isDictating ? 'Listening to voice...' : 'Voice Translate'}
                    </button>
                  </div>
                  </div>

                  {dictationNotice && (
                    <div className="text-xs text-amber-400 bg-amber-500/10 p-2 rounded-lg border border-amber-500/20 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{dictationNotice}</span>
                    </div>
                  )}

                  <textarea
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    disabled={isSending}
                    placeholder="Type an acoustic text payload or tap Voice Translate..."
                    className="w-full h-32 bg-zinc-950 border border-zinc-800 rounded-2xl p-4 text-sm resize-none focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/50 disabled:opacity-50 transition-all placeholder:text-zinc-600"
                  />
                </div>
              )}

              {/* Spectrum Display with Hologram Mesh and Live Wave */}
              <div className="h-28 bg-zinc-950/90 rounded-2xl border border-zinc-800/80 flex flex-col items-center justify-center relative overflow-hidden hologram-mesh-bg shadow-inner">
                {/* Laser scanline */}
                <div className="absolute inset-x-0 h-16 bg-gradient-to-b from-transparent via-emerald-500/10 to-transparent pointer-events-none animate-hologram-scan" />

                <canvas
                  ref={sendCanvasRef}
                  width={640}
                  height={112}
                  className="w-full h-full opacity-90 relative z-10"
                />

                {!isSending && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none z-0">
                    <div className="flex items-end gap-1 mb-2 h-7">
                      {[35, 60, 25, 75, 45, 85, 30, 65, 40, 80, 25, 55, 90, 35, 70, 50].map((h, i) => (
                        <div
                          key={i}
                          className="w-1 bg-gradient-to-t from-emerald-500/40 via-teal-400/60 to-emerald-300 rounded-full sonic-eq-bar"
                          style={{
                            height: `${h}%`,
                            animationDelay: `${(i * 0.08).toFixed(2)}s`
                          }}
                        />
                      ))}
                    </div>
                    <span className="text-zinc-500 text-[11px] font-mono tracking-wider flex items-center gap-1.5 uppercase">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      Acoustic Synthesizer Ready (18-20 kHz)
                    </span>
                  </div>
                )}

                {isSending && (
                  <>
                    <div
                      className="absolute top-0 left-0 h-1.5 bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 transition-all duration-75 shadow-[0_0_15px_rgba(52,211,153,0.9)] z-20"
                      style={{ width: `${sendProgress}%` }}
                    />
                    <div className="absolute bottom-2 right-3 z-20 font-mono text-[10px] text-emerald-300 bg-emerald-950/90 px-2.5 py-0.5 rounded-full border border-emerald-500/40 flex items-center gap-1.5 shadow-md">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                      <span className="font-bold tracking-wider">
                        {transmissionSpeed === 'turbo' ? '🚀 TURBO' : transmissionSpeed === 'ultra' ? '⚡ ULTRA' : '📡'} TRANSMITTING: {Math.round(sendProgress)}%
                      </span>
                    </div>
                  </>
                )}
              </div>

              {/* Acoustic Transmission Speed Toggle */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between bg-zinc-950/70 p-2.5 rounded-2xl border border-zinc-800/80 gap-2 mt-3">
                <div className="flex items-center gap-1.5 px-1">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-xs font-semibold text-zinc-300">Acoustic Speed:</span>
                  <span className="text-[10px] text-zinc-500 hidden sm:inline">
                    (Faster sound tones = instant send)
                  </span>
                </div>
                <div className="flex items-center gap-1.5 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setTransmissionSpeed('turbo')}
                    disabled={isSending}
                    className={`flex-1 sm:flex-none px-2.5 py-1 text-[11px] font-bold rounded-xl transition-all cursor-pointer ${
                      transmissionSpeed === 'turbo'
                        ? 'bg-gradient-to-r from-amber-500/30 to-orange-500/30 text-amber-300 border border-amber-500/50 shadow-sm'
                        : 'bg-zinc-900/60 text-zinc-400 hover:text-zinc-200 border border-zinc-800'
                    }`}
                    title="Turbo: 40ms tone / 15ms pause (~1.1s total)"
                  >
                    🚀 Turbo (~1.1s)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTransmissionSpeed('ultra')}
                    disabled={isSending}
                    className={`flex-1 sm:flex-none px-2.5 py-1 text-[11px] font-bold rounded-xl transition-all cursor-pointer ${
                      transmissionSpeed === 'ultra'
                        ? 'bg-gradient-to-r from-emerald-500/30 to-teal-500/30 text-emerald-300 border border-emerald-500/50 shadow-sm'
                        : 'bg-zinc-900/60 text-zinc-400 hover:text-zinc-200 border border-zinc-800'
                    }`}
                    title="Ultra Fast: 50ms tone / 18ms pause (~1.4s total) - Recommended"
                  >
                    ⚡ Ultra (~1.4s)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTransmissionSpeed('standard')}
                    disabled={isSending}
                    className={`flex-1 sm:flex-none px-2.5 py-1 text-[11px] font-bold rounded-xl transition-all cursor-pointer ${
                      transmissionSpeed === 'standard'
                        ? 'bg-zinc-800 text-zinc-200 border border-zinc-700'
                        : 'bg-zinc-900/60 text-zinc-400 hover:text-zinc-200 border border-zinc-800'
                    }`}
                    title="Standard: 65ms tone / 22ms pause (~1.8s total)"
                  >
                    🛡️ Normal (~1.8s)
                  </button>
                </div>
              </div>

              {/* Send Action Buttons */}
              <div className="flex flex-col sm:flex-row gap-3 mt-4">
                <button
                  onClick={handleSend}
                  disabled={isBroadcastDisabled()}
                  className="relative overflow-hidden flex-1 py-4 bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-emerald-950 font-extrabold rounded-2xl flex items-center justify-center gap-2.5 disabled:opacity-40 transition-all duration-300 shadow-[0_0_25px_rgba(16,185,129,0.35)] hover:shadow-[0_0_35px_rgba(16,185,129,0.6)] active:scale-[0.98] cursor-pointer group"
                >
                  <div className="absolute inset-0 w-1/2 h-full bg-gradient-to-r from-transparent via-white/30 to-transparent pointer-events-none animate-shimmer-sweep" />
                  {isSending ? (
                    <>
                      <RefreshCw className="w-5 h-5 animate-spin" />
                      <span>Broadcasting Sound Wave...</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-5 h-5 group-hover:scale-110 transition-transform" />
                      <span>Play Sound (Acoustic Broadcast)</span>
                    </>
                  )}
                </button>
                <button
                  onClick={handleDownload}
                  disabled={isBroadcastDisabled()}
                  className="flex-1 py-4 bg-zinc-800/80 hover:bg-zinc-700 text-zinc-100 font-semibold rounded-2xl flex items-center justify-center gap-2.5 disabled:opacity-40 disabled:hover:bg-zinc-800 transition-all duration-300 border border-zinc-700 shadow-lg active:scale-[0.98]"
                >
                  <Download className="w-5 h-5 text-emerald-400" />
                  Download Audio (WAV)
                </button>
              </div>

              {/* Share Link Generation Card */}
              {((sendMode === 'image' && realImageDataUrl) ||
                (sendMode === 'video' && realVideoDataUrl) ||
                (sendMode === 'audio' && realAudioDataUrl) ||
                (sendMode === 'text' && message.trim())) && (
                <div className="mt-2">
                  {generatedShareUrl &&
                  lastSharedToken ===
                    (sendMode === 'image'
                      ? imageAcousticToken
                      : sendMode === 'video'
                      ? videoAcousticToken
                      : sendMode === 'audio'
                      ? audioAcousticToken
                      : textAcousticToken) ? (
                    <ShareLinkCard
                      type={sendMode}
                      token={lastSharedToken}
                      shareUrl={generatedShareUrl}
                      isGenerating={isPublishingShare}
                      itemName={
                        sendMode === 'image'
                          ? realImageMeta?.name
                          : sendMode === 'video'
                          ? realVideoMeta?.name
                          : sendMode === 'audio'
                          ? realAudioMeta?.name
                          : 'Encrypted Text Payload'
                      }
                      onPlaySound={handleSend}
                      isPlayingSound={isSending}
                      onOpenInListen={(url) => {
                        setActiveTab('receive');
                        handleManualPasteAndDecode(url);
                      }}
                      onDeepAnalysis={() =>
                        handleGetInsight(
                          'broadcast-' + lastSharedToken,
                          sendMode === 'text' ? message : undefined,
                          sendMode === 'image'
                            ? realImageDataUrl || undefined
                            : sendMode === 'video'
                            ? realVideoDataUrl || undefined
                            : sendMode === 'audio'
                            ? realAudioDataUrl || undefined
                            : undefined,
                          sendMode === 'image'
                            ? realImageMeta?.mimeType
                            : sendMode === 'video'
                            ? realVideoMeta?.mimeType
                            : sendMode === 'audio'
                            ? realAudioMeta?.mimeType
                            : undefined,
                          sendMode === 'image'
                            ? realImageMeta
                            : sendMode === 'video'
                            ? realVideoMeta
                            : realAudioMeta,
                          sendMode,
                          lastSharedToken
                        )
                      }
                      isAnalyzing={aiInsights['broadcast-' + lastSharedToken]?.loading}
                      deepAnalysisResult={aiInsights['broadcast-' + lastSharedToken]?.result}
                    />
                  ) : (
                    <button
                      onClick={() => ensureAndPublishShareLink(true)}
                      disabled={isPublishingShare || isBroadcastDisabled()}
                      className="w-full py-3.5 px-4 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 rounded-2xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-md active:scale-95"
                    >
                      {isPublishingShare ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin text-emerald-400" />
                          <span>Generating Acoustic Sound & Share Link...</span>
                        </>
                      ) : (
                        <>
                          <Share2 className="w-4 h-4 text-emerald-400" />
                          <span>Generate Sound Wave & Share Link</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              )}

              {/* Google Drive Sync Widget */}
              {((sendMode === 'image' && realImageDataUrl) ||
                (sendMode === 'video' && realVideoDataUrl) ||
                (sendMode === 'audio' && realAudioDataUrl)) && (
                <div className="p-3 bg-zinc-900/90 border border-emerald-500/30 rounded-2xl flex items-center justify-between gap-3 shadow-md">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                      <HardDrive className="w-4.5 h-4.5" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-zinc-200">Google Drive Integration</p>
                      <p className="text-[11px] text-zinc-400">
                        {googleDriveLink ? 'Synced to your Google Drive successfully!' : 'Upload & backup directly to Google Drive'}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={handleSyncToGoogleDrive}
                    disabled={isUploadingToDrive}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-xl transition-all shadow-md flex items-center gap-1.5 shrink-0 disabled:opacity-50 active:scale-95"
                  >
                    {isUploadingToDrive ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        Syncing...
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5" />
                        {googleDriveLink ? 'Re-Sync Drive' : 'Sync to Drive'}
                      </>
                    )}
                  </button>
                </div>
              )}

              {googleDriveLink && (
                <div className="text-xs bg-zinc-950/80 p-3 rounded-xl border border-emerald-500/20 flex items-center justify-between gap-2">
                  <span className="text-zinc-300 truncate font-mono text-[11px]">{googleDriveLink}</span>
                  <a
                    href={googleDriveLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-emerald-400 hover:underline shrink-0 text-xs font-semibold flex items-center gap-1"
                  >
                    Open Drive Link ↗
                  </a>
                </div>
              )}

              {/* Helpful Hint */}
              <div className="p-3 bg-zinc-950/50 rounded-xl border border-zinc-800/80 flex items-start gap-2.5 text-xs text-zinc-400">
                <Info className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <p>
                  <strong>How it works:</strong> "Play Sound" broadcasts short acoustic frequencies through your speakers and syncs live to any open Listener tab, while the <strong>SoundLink Share Link</strong> lets anyone tap to immediately decode your {sendMode === 'image' ? 'photo' : sendMode === 'video' ? 'video' : sendMode === 'audio' ? 'song' : 'message'}!
                </p>
              </div>

              {/* Official Creator & Community Hub (Telegram & Instagram + APK Updates) */}
              <div className="p-4 rounded-2xl premium-aurora-card border border-emerald-500/35 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5 relative overflow-hidden">
                <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-emerald-400 via-cyan-400 to-pink-400" />
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-500/20 via-cyan-500/20 to-pink-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-300 shrink-0 animate-float-subtle">
                    <Crown className="w-5 h-5 text-amber-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs sm:text-sm font-extrabold text-white tracking-tight">
                        SoundLink Official Community & APK Hub
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold uppercase tracking-wider">
                        Creator @shivansh10120
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      Join our official Telegram channel for the latest Android APK builds, secret acoustic drops, and follow on Instagram!
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
                  <a
                    href={TELEGRAM_CHANNEL_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 sm:flex-none px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500/25 to-cyan-500/25 hover:from-sky-500/35 hover:to-cyan-500/35 border border-sky-400/50 text-sky-200 text-xs font-bold flex items-center justify-center gap-1.5 shadow-md transition-all active:scale-95"
                  >
                    <Send className="w-3.5 h-3.5 text-sky-400" />
                    <span>Join Telegram</span>
                    <ExternalLink className="w-3 h-3 opacity-75" />
                  </a>
                  <a
                    href={INSTAGRAM_PROFILE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 sm:flex-none px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-pink-500/25 to-rose-500/25 hover:from-pink-500/35 hover:to-rose-500/35 border border-pink-400/50 text-pink-200 text-xs font-bold flex items-center justify-center gap-1.5 shadow-md transition-all active:scale-95"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-pink-400" />
                    <span>Instagram</span>
                    <ExternalLink className="w-3.5 h-3.5 opacity-75" />
                  </a>
                </div>
              </div>

              {/* Transmission History */}
              {sentHistory.length > 0 && (
                <div className="space-y-4 pt-4 border-t border-zinc-800/60 mt-6">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                      Transmission History
                    </span>
                    <span className="text-xs text-zinc-500 bg-zinc-900 px-2.5 py-1 rounded-full border border-zinc-800">
                      {sentHistory.length} Sent
                    </span>
                  </div>
                  <div className="space-y-3 max-h-[250px] overflow-y-auto pr-2 custom-scrollbar">
                    {sentHistory.map((item) => (
                      <div key={item.id} className="p-3 rounded-2xl glass-panel text-sm flex flex-col gap-2.5 shadow-md animate-fade-in-up">
                        <div className="flex items-center justify-between text-xs text-zinc-400">
                          <span className="flex items-center gap-1.5 font-medium text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {item.type === 'text' ? 'Text Payload' : item.type === 'audio' ? 'Audio Payload' : item.type === 'video' ? 'Video Payload' : 'Image Payload'}
                          </span>
                          <div className="flex items-center gap-2">
                            {item.shareUrl && (
                              <button
                                onClick={async () => {
                                  try {
                                    await navigator.clipboard.writeText(item.shareUrl!);
                                    setLiveHex(`COPIED: Share link for #${item.token || 'item'} copied!`);
                                  } catch (e) {}
                                }}
                                className="text-[11px] px-2 py-0.5 rounded bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/25 flex items-center gap-1 transition-all"
                                title="Copy direct share link"
                              >
                                <Share2 className="w-3 h-3" />
                                <span>Copy Link</span>
                              </button>
                            )}
                            <span className="text-zinc-500 text-[11px]">{item.time}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          {item.previewUrl && item.type === 'image' && (
                            <img src={item.previewUrl} alt="preview" className="w-10 h-10 object-cover rounded-lg border border-zinc-700 shadow-sm shrink-0" />
                          )}
                          {item.previewUrl && item.type === 'video' && (
                            <video src={item.previewUrl} className="w-10 h-10 object-cover rounded-lg border border-zinc-700 shadow-sm shrink-0" />
                          )}
                          {item.previewUrl && item.type === 'audio' && (
                            <div className="w-10 h-10 bg-emerald-500/10 border border-emerald-500/20 rounded-lg flex items-center justify-center shrink-0">
                              <Volume2 className="w-5 h-5 text-emerald-400" />
                            </div>
                          )}
                          {!item.previewUrl && item.type === 'text' && (
                            <div className="w-10 h-10 bg-zinc-800/80 border border-zinc-700 rounded-lg flex items-center justify-center shrink-0">
                              <span className="text-zinc-400 font-serif text-lg">T</span>
                            </div>
                          )}
                          <div className="text-zinc-200 text-sm font-medium truncate flex-1 leading-tight">
                            {item.name || 'Unknown Payload'}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            </div>
          ) : (
            /* Receive Tab */
            <div className="max-w-5xl mx-auto w-full flex-1 min-h-0 space-y-5 animate-in fade-in duration-200 overflow-y-auto pb-10 pr-1 sm:pr-2">
              {/* Top Back & Status Bar inside Receive Tab */}
              <div className="flex items-center justify-between gap-2 p-3 rounded-2xl expo-glass-bar border border-white/10">
                <div className="flex items-center gap-2.5">
                  <button
                    onClick={() => handleNavigateTab('send')}
                    className="px-3 py-1.5 rounded-xl expo-glass-button text-zinc-200 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                    title="Back to Broadcast Tab"
                  >
                    <ArrowLeft className="w-4 h-4 text-emerald-400" />
                    <span>Back to Broadcast</span>
                  </button>
                  <span className="text-xs sm:text-sm font-bold text-white">Acoustic Receiver & Link Decoder</span>
                </div>
                <span className="text-[10px] sm:text-xs font-mono text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-lg border border-emerald-500/25">
                  {receivedMessages.length} Decoded
                </span>
              </div>
              
              {/* Received from Share Link Celebration Banner */}
              {linkReceivedPayload && (
                <ReceivedFromLinkBanner
                  payload={linkReceivedPayload}
                  onPlaySound={handlePlayLinkAcousticSound}
                  isPlayingSound={isPlayingLinkSound}
                  soundProgress={linkSoundProgress}
                  onDismiss={() => setLinkReceivedPayload(null)}
                  onScrollToItem={() => {
                    const el = document.getElementById('decoded-feed');
                    if (el) el.scrollIntoView({ behavior: 'smooth' });
                  }}
                />
              )}

              {/* Manual SoundLink URL or Token Paste Bar */}
              <ManualPasteBar
                onPasteAndDecode={handleManualPasteAndDecode}
                isLoading={isManualDecoding}
              />

              {/* Receiver Spectrum Display with Cyberpunk Sonar Radar */}
              <div className="h-36 bg-zinc-950/90 rounded-2xl border border-zinc-800/80 flex flex-col items-center justify-center relative overflow-hidden hologram-mesh-bg shadow-inner">
                {/* Laser scanline */}
                <div className="absolute inset-x-0 h-16 bg-gradient-to-b from-transparent via-cyan-500/10 to-transparent pointer-events-none animate-hologram-scan" />

                {/* Radar Sonar Rings & Sweeping Beam */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden">
                  <div className="w-56 h-56 rounded-full border border-emerald-500/20" />
                  <div className="w-36 h-36 rounded-full border border-cyan-500/20" />
                  <div className="w-20 h-20 rounded-full border border-emerald-500/15" />
                  {isListening && (
                    <div className="absolute w-56 h-56 rounded-full bg-[conic-gradient(from_0deg,transparent_0deg,rgba(16,185,129,0.3)_340deg,transparent_360deg)] animate-sonar-sweep" />
                  )}
                </div>

                <canvas
                  ref={receiveCanvasRef}
                  width={640}
                  height={144}
                  className="w-full h-full opacity-90 relative z-10"
                />

                {!isListening && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-zinc-500 pointer-events-none z-10">
                    <div className="w-11 h-11 rounded-2xl border border-emerald-500/30 flex items-center justify-center mb-1.5 bg-emerald-500/10 shadow-[0_0_20px_rgba(16,185,129,0.2)]">
                      <RadioReceiver className="w-5 h-5 text-emerald-400 animate-pulse" />
                    </div>
                    <span className="text-xs uppercase tracking-widest font-mono text-zinc-300 font-bold">Microphone Standby</span>
                    <span className="text-[10px] text-emerald-400 font-mono mt-0.5">
                      Ready to decode high-frequency acoustic waves
                    </span>
                  </div>
                )}
              </div>

              {receiveError && (
                <div className="p-4 bg-red-500/10 border border-red-500/25 rounded-2xl flex items-start gap-3 text-red-400 text-sm">
                  <AlertCircle className="w-5 h-5 shrink-0" />
                  <p>{receiveError}</p>
                </div>
              )}

              {/* Listening Action Buttons */}
              <div className="flex flex-col sm:flex-row gap-3 mt-4">
                <button
                  onClick={toggleListening}
                  className={`relative overflow-hidden flex-1 py-4 font-extrabold rounded-2xl flex items-center justify-center gap-2.5 transition-all duration-300 shadow-lg active:scale-[0.98] cursor-pointer group ${
                    isListening
                      ? 'bg-red-500/20 text-red-400 hover:bg-red-500/30 border border-red-500/40 shadow-[0_0_25px_rgba(239,68,68,0.3)]'
                      : 'bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-emerald-950 shadow-[0_0_25px_rgba(16,185,129,0.35)] hover:shadow-[0_0_35px_rgba(16,185,129,0.6)]'
                  }`}
                >
                  <div className="absolute inset-0 w-1/2 h-full bg-gradient-to-r from-transparent via-white/30 to-transparent pointer-events-none animate-shimmer-sweep" />
                  {isListening ? (
                    <>
                      <div className="w-3 h-3 rounded-full bg-red-400 animate-ping" />
                      <span>Auto-Listening Live (Tap to Pause)</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-5 h-5 group-hover:scale-110 transition-transform" />
                      <span>Start Auto-Listening (Mic + Live Freq)</span>
                    </>
                  )}
                </button>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 py-4 bg-zinc-800/80 hover:bg-zinc-700 text-zinc-100 font-semibold rounded-2xl flex items-center justify-center gap-2.5 transition-all duration-300 border border-zinc-700 shadow-lg active:scale-[0.98] cursor-pointer"
                >
                  <Upload className="w-5 h-5 text-emerald-400" />
                  Upload Audio File
                </button>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  accept="audio/*"
                  className="hidden"
                />
              </div>

              {/* Live Signal Status */}
              <div className="bg-zinc-950/80 rounded-2xl border border-zinc-800/80 p-4 min-h-[110px] flex flex-col shadow-[inset_0_0_20px_rgba(0,0,0,0.5)] relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-emerald-500/20 to-transparent" />
                <div className="text-xs font-semibold text-zinc-500 uppercase tracking-widest mb-2 flex justify-between z-10">
                  <span>Live Signal Stream</span>
                  {isListening && (
                    <span className="text-emerald-400 flex items-center gap-1.5 font-mono text-[10px] bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 animate-pulse">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> ACTIVE
                    </span>
                  )}
                </div>
                <div className="font-mono text-emerald-400 text-sm break-all flex-1 z-10 text-shadow-glow">
                  {liveHex || <span className="text-zinc-600">Waiting for acoustic signals from speakers or audio files...</span>}
                </div>
              </div>

              {/* Decoded Messages / Images Feed */}
              {receivedMessages.length > 0 ? (
                <div id="decoded-feed" className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                      Decoded Payloads ({receivedMessages.length})
                    </span>
                    <button
                      onClick={() => setReceivedMessages([])}
                      className="text-xs text-zinc-500 hover:text-zinc-300"
                    >
                      Clear all
                    </button>
                  </div>

                  <div className="space-y-3">
                    {receivedMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`p-4 rounded-2xl glass-panel text-sm flex flex-col gap-3 shadow-md animate-fade-in-up ${
                          msg.source === 'link' ? 'border-emerald-500/40 shadow-[0_0_15px_rgba(16,185,129,0.15)]' : ''
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                          <div className="flex items-center gap-2">
                            <span className="flex items-center gap-1.5 font-medium text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {msg.type === 'text' ? 'Acoustic Text' : msg.type === 'audio' ? 'Fast Real Audio' : msg.type === 'video' ? 'Fast Real Video' : 'Real Original Photo'}
                            </span>
                            {msg.token && (
                              <span className="bg-emerald-500/10 text-emerald-300 font-mono text-[10px] px-2 py-0.5 rounded border border-emerald-500/20 font-semibold">
                                #{msg.token}
                              </span>
                            )}
                          </div>
                          
                          <div className="flex items-center gap-2">
                            <button
                              onClick={async () => {
                                const tokenOrText = msg.type === 'text' ? (msg.text || 'text') : (msg.token || 'SL-LINK');
                                try {
                                  await playAcousticSoundForPayload(msg.type, tokenOrText, undefined, receiveCanvasRef.current);
                                } catch (e) {
                                  console.error(e);
                                }
                              }}
                              className="text-[11px] px-2.5 py-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/25 rounded-lg font-medium flex items-center gap-1.5 transition-all active:scale-95"
                              title="Play the acoustic sound wave that encodes this file"
                            >
                              <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Play Sound Wave</span>
                            </button>

                            <span className="bg-zinc-900 px-2 py-0.5 rounded-md border border-zinc-800 text-[11px] flex items-center gap-1">
                              {msg.source === 'link' ? (
                                <>
                                  <Share2 className="w-3 h-3 text-emerald-400" />
                                  <span className="text-emerald-300 font-medium">Direct Link</span>
                                </>
                              ) : msg.source === 'mic' ? 'Microphone' : 'Audio File'}
                            </span>
                            <span className="text-zinc-500 text-[11px]">{msg.time}</span>
                          </div>
                        </div>

                        {msg.type === 'text' ? (
                          <div className="flex flex-col gap-2">
                            <div className="p-3 bg-zinc-900/80 rounded-xl border border-zinc-800/80 text-zinc-100 font-sans whitespace-pre-wrap break-words">
                              {msg.text
                                ? msg.text.split(/(https?:\/\/[^\s]+)/g).map((part, idx) =>
                                    /^https?:\/\/[^\s]+$/.test(part) ? (
                                      <a
                                        key={idx}
                                        href={part}
                                        target={part.includes('listenToken=') ? '_self' : '_blank'}
                                        rel="noopener noreferrer"
                                        onClick={(e) => {
                                          if (part.includes('listenToken=') || part.includes('token=')) {
                                            e.preventDefault();
                                            handleManualPasteAndDecode(part);
                                          }
                                        }}
                                        className="text-emerald-400 underline font-semibold hover:text-emerald-300 break-all"
                                      >
                                        {part}
                                      </a>
                                    ) : (
                                      <React.Fragment key={idx}>{part}</React.Fragment>
                                    )
                                  )
                                : ''}
                            </div>
                            
                            <div className="flex flex-col mt-2 gap-2">
                              {aiInsights[msg.id]?.loading ? (
                                <div className="relative overflow-hidden text-xs text-cyan-300 flex items-center gap-2 p-3 bg-zinc-900/70 rounded-xl border border-cyan-500/30">
                                  <div className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-cyan-500/15 to-transparent animate-deep-scan pointer-events-none" />
                                  <RefreshCw className="w-4 h-4 animate-spin text-cyan-400" />
                                  <span>Running Deep Signal & Semantic Analysis...</span>
                                </div>
                              ) : aiInsights[msg.id]?.result ? (
                                <div className="p-3.5 bg-zinc-900/90 rounded-xl border border-cyan-500/30 animate-card-enter">
                                  <div className="flex items-center justify-between mb-2 text-xs font-bold text-cyan-400 uppercase tracking-wider">
                                    <span className="flex items-center gap-1.5">
                                      <Sparkles className="w-3.5 h-3.5" /> Deep Analysis Report
                                    </span>
                                    {msg.token && <span className="font-mono text-[10px] text-emerald-400">#{msg.token}</span>}
                                  </div>
                                  <div className="text-xs text-zinc-200 whitespace-pre-wrap leading-relaxed">{aiInsights[msg.id].result}</div>
                                </div>
                              ) : aiInsights[msg.id]?.error ? (
                                <div className="p-3 bg-red-500/10 rounded-xl border border-red-500/20 text-xs text-red-400">
                                  Error: {aiInsights[msg.id].error}
                                </div>
                              ) : (
                                <button
                                  onClick={() => handleGetInsight(msg.id, msg.text, undefined, 'text/plain', undefined, 'text', msg.token)}
                                  className="self-start text-xs font-semibold flex items-center gap-1.5 px-3 py-1.5 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 rounded-xl transition-all border border-cyan-500/30 active:scale-95 cursor-pointer"
                                >
                                  <Sparkles className="w-3.5 h-3.5 text-cyan-400" /> Run Deep Analysis
                                </button>
                              )}
                            </div>
                          </div>
                        ) : msg.audioDataUrl ? (
                          <div className="flex flex-col items-center gap-3 bg-zinc-900/60 rounded-xl p-3 border border-zinc-800">
                            <div className="relative w-full rounded-lg overflow-hidden border border-zinc-700 shadow-lg p-6 bg-zinc-950 flex flex-col items-center gap-4">
                              <div className="w-16 h-16 bg-emerald-500/10 rounded-full flex items-center justify-center">
                                <Music className="w-8 h-8 text-emerald-400" />
                              </div>
                              <audio
                                src={msg.audioDataUrl}
                                controls
                                className="w-full"
                              />
                            </div>
                            <div className="flex items-center justify-between w-full text-xs text-zinc-400 px-1">
                              <span>
                                {msg.audioMeta?.mimeType || 'audio/mp3'} • {(msg.audioMeta?.size || 0) > 1024 * 1024 ? `${((msg.audioMeta?.size || 0) / (1024 * 1024)).toFixed(1)} MB` : `${Math.round((msg.audioMeta?.size || 0) / 1024)} KB`}
                              </span>
                              <button
                                onClick={() => downloadFileToDevice(msg.audioDataUrl, msg.audioMeta?.name || 'soundlink_audio.mp3')}
                                className="px-3 py-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 rounded-lg border border-emerald-500/20 font-medium flex items-center gap-1 transition-colors cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" /> Download Audio
                              </button>
                            </div>
                            <div className="flex flex-col gap-2 w-full mt-2">
                              {aiInsights[msg.id]?.loading ? (
                                <div className="relative overflow-hidden text-xs text-cyan-300 flex items-center justify-center gap-2 p-3 bg-zinc-900/70 rounded-xl border border-cyan-500/30">
                                  <div className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-cyan-500/15 to-transparent animate-deep-scan pointer-events-none" />
                                  <RefreshCw className="w-4 h-4 animate-spin text-cyan-400" />
                                  <span>Running Deep Acoustic & Spectrum Analysis...</span>
                                </div>
                              ) : aiInsights[msg.id]?.result ? (
                                <div className="p-3.5 bg-zinc-900/90 rounded-xl border border-cyan-500/30 animate-card-enter">
                                  <div className="flex items-center justify-between mb-2 text-xs font-bold text-cyan-400 uppercase tracking-wider">
                                    <span className="flex items-center gap-1.5">
                                      <Sparkles className="w-3.5 h-3.5" /> Deep Analysis Report
                                    </span>
                                    {msg.token && <span className="font-mono text-[10px] text-emerald-400">#{msg.token}</span>}
                                  </div>
                                  <div className="text-xs text-zinc-200 whitespace-pre-wrap leading-relaxed">{aiInsights[msg.id].result}</div>
                                </div>
                              ) : aiInsights[msg.id]?.error ? (
                                <div className="p-3 bg-red-500/10 rounded-xl border border-red-500/20 text-xs text-red-400">
                                  Error: {aiInsights[msg.id].error}
                                </div>
                              ) : (
                                <button
                                  onClick={() => handleGetInsight(msg.id, undefined, msg.audioDataUrl, msg.audioMeta?.mimeType, msg.audioMeta, 'audio', msg.token)}
                                  className="w-full justify-center text-xs font-semibold flex items-center gap-1.5 px-3 py-2 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 rounded-xl transition-all border border-cyan-500/30 active:scale-95 cursor-pointer"
                                >
                                  <Sparkles className="w-3.5 h-3.5 text-cyan-400" /> Run Deep Analysis on Audio
                                </button>
                              )}
                            </div>
                          </div>
                        ) : msg.videoDataUrl ? (
                          <div className="flex flex-col items-center gap-3 bg-zinc-900/60 rounded-xl p-3 border border-zinc-800">
                            <div className="relative w-full rounded-lg overflow-hidden border border-zinc-700 shadow-lg">
                              <video
                                src={msg.videoDataUrl}
                                controls
                                className="w-full max-h-64 object-contain bg-black"
                              />
                            </div>
                            <div className="flex items-center justify-between w-full text-xs text-zinc-400 px-1">
                              <span>
                                {msg.videoMeta?.mimeType || 'video/mp4'} • {(msg.videoMeta?.size || 0) > 1024 * 1024 ? `${((msg.videoMeta?.size || 0) / (1024 * 1024)).toFixed(1)} MB` : `${Math.round((msg.videoMeta?.size || 0) / 1024)} KB`}
                              </span>
                              <button
                                onClick={() => downloadFileToDevice(msg.videoDataUrl, msg.videoMeta?.name || 'soundlink_video.mp4')}
                                className="px-3 py-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 rounded-lg border border-emerald-500/20 font-medium flex items-center gap-1 transition-colors cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" /> Download Video
                              </button>
                            </div>
                            <div className="flex flex-col gap-2 w-full mt-2">
                              {aiInsights[msg.id]?.loading ? (
                                <div className="relative overflow-hidden text-xs text-cyan-300 flex items-center justify-center gap-2 p-3 bg-zinc-900/70 rounded-xl border border-cyan-500/30">
                                  <div className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-cyan-500/15 to-transparent animate-deep-scan pointer-events-none" />
                                  <RefreshCw className="w-4 h-4 animate-spin text-cyan-400" />
                                  <span>Running Deep Video & Frame Analysis...</span>
                                </div>
                              ) : aiInsights[msg.id]?.result ? (
                                <div className="p-3.5 bg-zinc-900/90 rounded-xl border border-cyan-500/30 animate-card-enter">
                                  <div className="flex items-center justify-between mb-2 text-xs font-bold text-cyan-400 uppercase tracking-wider">
                                    <span className="flex items-center gap-1.5">
                                      <Sparkles className="w-3.5 h-3.5" /> Deep Analysis Report
                                    </span>
                                    {msg.token && <span className="font-mono text-[10px] text-emerald-400">#{msg.token}</span>}
                                  </div>
                                  <div className="text-xs text-zinc-200 whitespace-pre-wrap leading-relaxed">{aiInsights[msg.id].result}</div>
                                </div>
                              ) : aiInsights[msg.id]?.error ? (
                                <div className="p-3 bg-red-500/10 rounded-xl border border-red-500/20 text-xs text-red-400">
                                  Error: {aiInsights[msg.id].error}
                                </div>
                              ) : (
                                <button
                                  onClick={() => handleGetInsight(msg.id, undefined, msg.videoDataUrl, msg.videoMeta?.mimeType, msg.videoMeta, 'video', msg.token)}
                                  className="w-full justify-center text-xs font-semibold flex items-center gap-1.5 px-3 py-2 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 rounded-xl transition-all border border-cyan-500/30 active:scale-95 cursor-pointer"
                                >
                                  <Sparkles className="w-3.5 h-3.5 text-cyan-400" /> Run Deep Analysis on Video
                                </button>
                              )}
                            </div>
                          </div>
                        ) : msg.imageDataUrl ? (
                          <div className="flex flex-col items-center gap-3 bg-zinc-900/60 rounded-xl p-3 border border-zinc-800">
                            <div className="relative max-h-64 rounded-lg overflow-hidden border border-zinc-700 shadow-lg">
                              <img
                                src={msg.imageDataUrl}
                                alt="Decoded Real Photo"
                                className="max-h-64 object-contain"
                              />
                            </div>
                            <div className="flex items-center justify-between w-full text-xs text-zinc-400 px-1">
                              <span>
                                {msg.imageMeta?.width || 800} × {msg.imageMeta?.height || 800}px
                              </span>
                              <button
                                onClick={() => downloadFileToDevice(msg.imageDataUrl, msg.imageMeta?.name || 'soundlink_photo.png')}
                                className="px-3 py-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 rounded-lg border border-emerald-500/20 font-medium flex items-center gap-1 transition-colors cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" /> Download Photo
                              </button>
                            </div>
                            <div className="flex flex-col gap-2 w-full mt-2">
                              {aiInsights[msg.id]?.loading ? (
                                <div className="relative overflow-hidden text-xs text-cyan-300 flex items-center justify-center gap-2 p-3 bg-zinc-900/70 rounded-xl border border-cyan-500/30">
                                  <div className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-cyan-500/15 to-transparent animate-deep-scan pointer-events-none" />
                                  <RefreshCw className="w-4 h-4 animate-spin text-cyan-400" />
                                  <span>Running Deep Visual & Signal Analysis...</span>
                                </div>
                              ) : aiInsights[msg.id]?.result ? (
                                <div className="p-3.5 bg-zinc-900/90 rounded-xl border border-cyan-500/30 animate-card-enter">
                                  <div className="flex items-center justify-between mb-2 text-xs font-bold text-cyan-400 uppercase tracking-wider">
                                    <span className="flex items-center gap-1.5">
                                      <Sparkles className="w-3.5 h-3.5" /> Deep Analysis Report
                                    </span>
                                    {msg.token && <span className="font-mono text-[10px] text-emerald-400">#{msg.token}</span>}
                                  </div>
                                  <div className="text-xs text-zinc-200 whitespace-pre-wrap leading-relaxed">{aiInsights[msg.id].result}</div>
                                </div>
                              ) : aiInsights[msg.id]?.error ? (
                                <div className="p-3 bg-red-500/10 rounded-xl border border-red-500/20 text-xs text-red-400">
                                  Error: {aiInsights[msg.id].error}
                                </div>
                              ) : (
                                <button
                                  onClick={() => handleGetInsight(msg.id, undefined, msg.imageDataUrl, msg.imageMeta?.mimeType, msg.imageMeta, 'image', msg.token)}
                                  className="w-full justify-center text-xs font-semibold flex items-center gap-1.5 px-3 py-2 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 rounded-xl transition-all border border-cyan-500/30 active:scale-95 cursor-pointer"
                                >
                                  <Sparkles className="w-3.5 h-3.5 text-cyan-400" /> Run Deep Analysis on Photo
                                </button>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col gap-2 p-4 bg-red-500/10 rounded-xl border border-red-500/20 text-red-100/90 text-xs text-center">
                            <div className="flex items-center justify-center gap-1.5 font-semibold text-red-400">
                               <Info className="w-4 h-4" /> Cloud Fetch Failed
                            </div>
                            <p>
                              Received token: <strong className="font-mono bg-red-500/20 px-1 py-0.5 rounded text-red-300">{msg.text?.match(/\[(.*?)\]/)?.[1] || 'UNKNOWN'}</strong>
                            </p>
                            <p className="text-[11px] opacity-80 mt-1">
                              The token was received successfully via microphone, but the associated {msg.type} could not be downloaded from the cloud. The sender may need to re-broadcast it, or you can try sharing via the <strong>Download Audio (WAV)</strong> button.
                            </p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="py-12 px-6 rounded-2xl border border-zinc-800/60 bg-zinc-950/40 border-dashed flex flex-col items-center justify-center text-center animate-fade-in-up">
                  <div className="w-16 h-16 bg-zinc-900 rounded-full border border-zinc-800 flex items-center justify-center mb-4 shadow-inner">
                    <RadioReceiver className="w-7 h-7 text-zinc-500" />
                  </div>
                  <h3 className="text-zinc-200 font-semibold mb-1">No Payloads Received</h3>
                  <p className="text-zinc-500 text-sm max-w-sm">
                    Activate the microphone above and play a SoundLink audio file on another device to receive photos, videos, or messages.
                  </p>
                </div>
              )}

            </div>
          )}
        </div>
      </div>
    
      {/* Storage Manager Modal */}
      {showStorageManager && (
        <StorageManagerModal onClose={() => setShowStorageManager(false)} />
      )}

      {/* Developer Master Panel Modal */}
      {showDevPanel && isDeveloperUser(user?.email, user?.username, userProfile) && (
        <DeveloperPanel 
          onClose={() => setShowDevPanel(false)} 
          currentUser={user}
        />
      )}

      {/* Global Active or Incoming Call Modal */}
      {activeCallSession && (
        <CallModal
          callSession={activeCallSession}
          callService={callServiceRef.current}
          isIncoming={isIncomingCall}
          currentUser={user}
          onClose={() => {
            setActiveCallSession(null);
            setIsIncomingCall(false);
          }}
        />
      )}

      {/* Mic Permission Modal */}
      {showMicModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden transform transition-all">
            <div className="p-6 text-center">
              <div className="w-16 h-16 bg-emerald-500/10 rounded-full flex items-center justify-center mx-auto mb-4 border border-emerald-500/20">
                <Mic className="w-8 h-8 text-emerald-400" />
              </div>
              <h3 className="text-xl font-bold text-white mb-2">Microphone Access Needed</h3>
              <p className="text-zinc-400 text-sm mb-6">
                SoundLink requires microphone access to listen for and decode acoustic frequencies. 
                Please click "Allow" on the browser prompt to continue.
              </p>
              <div className="flex gap-3">
                <button 
                  onClick={() => setShowMicModal(false)}
                  className="flex-1 py-3 px-4 bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl font-medium transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={startMic}
                  className="flex-1 py-3 px-4 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 rounded-xl font-bold transition-colors shadow-lg shadow-emerald-500/20"
                >
                  Continue
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {showCustomLoginModal && (
        <CustomLoginModal
          isOpen={showCustomLoginModal}
          onClose={() => setShowCustomLoginModal(false)}
          onLoginSuccess={handleCustomLoginSuccess}
        />
      )}

      {/* App Theme Selector Modal */}
      {showThemeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in-up">
          <div className="w-full max-w-md bg-zinc-950/95 border border-white/15 rounded-3xl p-5 sm:p-6 shadow-2xl relative overflow-hidden">
            <div className="flex items-center justify-between pb-4 border-b border-zinc-800">
              <div className="flex items-center gap-2">
                <Palette className="w-5 h-5 text-emerald-400" />
                <h3 className="text-base sm:text-lg font-bold text-white">App Ambiance & Theme</h3>
              </div>
              <button
                onClick={() => setShowThemeModal(false)}
                className="w-8 h-8 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white flex items-center justify-center transition-colors text-sm"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-zinc-400 mt-2.5 mb-4">
              Select your favorite neon ambiance and glass accent theme for SoundLink:
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              {APP_THEMES.map((th) => {
                const isSelected = appTheme === th.id;
                return (
                  <button
                    key={th.id}
                    onClick={() => handleSelectAppTheme(th.id)}
                    className={`p-3 rounded-2xl border text-left transition-all relative flex flex-col justify-between h-24 ${
                      isSelected
                        ? 'bg-zinc-800/90 border-white/40 shadow-lg scale-[1.02]'
                        : 'bg-zinc-900/60 border-zinc-800 hover:border-zinc-700 hover:bg-zinc-900'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-white">{th.name}</span>
                      {isSelected && (
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.8)]" />
                      )}
                    </div>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full border self-start font-medium ${th.badge}`}>
                      {th.id.toUpperCase()}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setShowThemeModal(false)}
                className="px-5 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl text-xs font-semibold transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
