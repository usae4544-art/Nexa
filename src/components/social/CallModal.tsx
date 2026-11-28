import React, { useEffect, useRef, useState } from 'react';
import { Phone, PhoneOff, Mic, MicOff, Video as VideoIcon, VideoOff, Maximize2, Minimize2, Shield, Camera } from 'lucide-react';
import { WebRTCCallService, CallSession, stopRingtone, playCallEndedSound } from '../../lib/webrtcCall';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../../firebase';

interface Props {
  callSession: CallSession | null;
  callService: WebRTCCallService;
  isIncoming: boolean;
  currentUser: any;
  onClose: () => void;
}

export function CallModal({ callSession, callService, isIncoming, currentUser, onClose }: Props) {
  const [callStatus, setCallStatus] = useState<string>(callSession?.status || 'ringing');
  const [localStream, setLocalStream] = useState<MediaStream | null>(callService.localStream);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(callService.remoteStream);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isSimulated, setIsSimulated] = useState(callService.isSimulatedMedia);
  const [upgradingMedia, setUpgradingMedia] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);

  const otherUser = isIncoming ? callSession?.caller : callSession?.receiver;
  const isVideo = callSession?.type === 'video';

  const handleRetryHardware = async () => {
    setUpgradingMedia(true);
    const success = await callService.upgradeToHardwareMedia(isVideo ? 'video' : 'voice');
    setUpgradingMedia(false);
    if (success) {
      setIsSimulated(false);
      if (callService.localStream) {
        setLocalStream(callService.localStream);
      }
    }
  };

  const handleCopyDirectLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2500);
    } catch (e) {}
  };

  // Duration timer
  useEffect(() => {
    let timer: any = null;
    if (callStatus === 'accepted') {
      timer = setInterval(() => {
        setCallDuration((prev) => prev + 1);
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [callStatus]);

  // Subscribe to callService events for real-time stream and status updates
  useEffect(() => {
    const unsub = callService.addListener({
      onStatusChange: (status) => {
        setCallStatus(status);
        if (status === 'ended' || status === 'declined') {
          setTimeout(() => {
            onClose();
          }, 1200);
        }
      },
      onLocalStream: (stream) => {
        setLocalStream(stream);
      },
      onRemoteStream: (stream) => {
        setRemoteStream(stream);
      },
      onSimulatedChange: (sim) => {
        setIsSimulated(sim);
      },
    });

    // If streams are already present on service, initialize state
    if (callService.localStream) setLocalStream(callService.localStream);
    if (callService.remoteStream) setRemoteStream(callService.remoteStream);
    setIsSimulated(callService.isSimulatedMedia);
    if (callService.currentStatus && callService.currentStatus !== 'idle') {
      setCallStatus(callService.currentStatus);
    }

    return unsub;
  }, [callService, onClose]);

  // Real-time Firestore sync: instantly stops ringtone and dismisses modal if caller cancels or times out
  useEffect(() => {
    if (!callSession?.id) return;
    const unsub = onSnapshot(doc(db, 'calls', callSession.id), (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      if (data?.status === 'ended' || data?.status === 'declined' || data?.status === 'missed') {
        stopRingtone();
        playCallEndedSound();
        setCallStatus(data.status);
        setTimeout(() => {
          onClose();
        }, 1200);
      }
    });
    return () => unsub();
  }, [callSession?.id, onClose]);

  // Bind local stream to local video element
  useEffect(() => {
    if (localVideoRef.current && localStream) {
      if (localVideoRef.current.srcObject !== localStream) {
        localVideoRef.current.srcObject = localStream;
      }
      localVideoRef.current.play().catch((e) => {
        console.warn("Local video autoplay prevented:", e?.message);
      });
    }
  }, [localStream, callStatus, isVideo]);

  // Bind remote stream to remote video and audio elements
  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      if (remoteVideoRef.current.srcObject !== remoteStream) {
        remoteVideoRef.current.srcObject = remoteStream;
      }
      remoteVideoRef.current.play().catch((e) => {
        console.warn("Remote video autoplay prevented:", e?.message);
      });
    }

    if (remoteAudioRef.current && remoteStream) {
      if (remoteAudioRef.current.srcObject !== remoteStream) {
        remoteAudioRef.current.srcObject = remoteStream;
      }
      remoteAudioRef.current.play().catch((e) => {
        console.warn("Remote audio autoplay prevented:", e?.message);
      });
    }
  }, [remoteStream, callStatus, isVideo]);

  const handleAccept = async () => {
    if (!callSession) return;
    try {
      setCallStatus('connecting');
      await callService.answerCall(callSession);
    } catch (err: any) {
      console.warn("Notice while answering call:", err?.message || err);
      handleClose();
    }
  };

  const handleDecline = async () => {
    if (callSession) {
      await callService.declineCall(callSession.id);
    }
    handleClose();
  };

  const handleEnd = async () => {
    await callService.endCall();
    handleClose();
  };

  const handleToggleMute = () => {
    const muted = callService.toggleMute();
    setIsMuted(muted);
  };

  const handleToggleVideo = () => {
    const videoOff = callService.toggleVideo();
    setIsVideoOff(videoOff);
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  const handleClose = () => {
    stopRingtone();
    callService.cleanup();
    onClose();
  };

  // Ensure cleanup on component unmount
  useEffect(() => {
    return () => {
      stopRingtone();
      callService.cleanup();
    };
  }, []);

  const formatDuration = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  if (!callSession) return null;

  // Incoming Call Full-Screen View
  if (isIncoming && callStatus === 'ringing') {
    return (
      <div className="fixed inset-0 z-50 bg-zinc-950 flex flex-col items-center justify-between p-6 sm:p-12 overflow-hidden select-none">
        {/* Dynamic Liquid Glass Ambient Glow Orbs */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden z-0">
          <div className="liquid-orb liquid-orb-emerald w-96 h-96 top-[10%] left-[15%]" />
          <div className="liquid-orb liquid-orb-cyan w-96 h-96 bottom-[10%] right-[15%]" />
        </div>

        {/* Top Header */}
        <div className="w-full max-w-4xl flex items-center justify-between z-20">
          <div className="flex items-center gap-3">
            <div className="w-3 h-3 rounded-full bg-emerald-400 animate-ping"></div>
            <div>
              <h2 className="text-white font-semibold text-base sm:text-lg">SoundLink Secure Call</h2>
              <p className="text-xs text-zinc-400">Encrypted P2P HD Connection</p>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-2 text-xs text-zinc-400 bg-zinc-900/80 border border-zinc-800 px-3 py-1.5 rounded-full backdrop-blur-md">
            <Shield className="w-3.5 h-3.5 text-emerald-400" />
            End-to-End Verified
          </div>
        </div>

        {/* Center Caller Showcase */}
        <div className="flex flex-col items-center justify-center gap-6 my-auto z-20 text-center">
          <div className="relative">
            {/* Animated liquid radar pulses */}
            <div className="absolute -inset-10 rounded-full bg-emerald-500/15 animate-liquid-radar pointer-events-none"></div>
            <div className="absolute -inset-5 rounded-full bg-emerald-500/25 animate-pulse pointer-events-none"></div>
            <img
              src={otherUser?.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${otherUser?.username || 'user'}`}
              alt={otherUser?.name || 'Caller'}
              className="w-36 h-36 sm:w-44 sm:h-44 rounded-full object-cover border-4 border-emerald-400/90 relative z-10 shadow-[0_0_50px_rgba(16,185,129,0.35)]"
            />
          </div>

          <div>
            <h3 className="text-2xl sm:text-3xl font-bold text-white mb-2">{otherUser?.name || 'Incoming Caller'}</h3>
            <p className="text-zinc-400 text-sm sm:text-base">@{otherUser?.username || 'contact'}</p>
          </div>

          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-xs sm:text-sm font-semibold tracking-wide backdrop-blur-md shadow-lg shadow-emerald-500/10">
            {isVideo ? <VideoIcon className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
            Incoming HD {isVideo ? 'Video' : 'Voice'} Call...
          </div>
        </div>

        {/* Bottom Full-Width Action Buttons */}
        <div className="w-full max-w-md flex items-center justify-around gap-6 z-20 pb-6">
          <button
            onClick={handleDecline}
            className="flex flex-col items-center gap-3 group cursor-pointer"
          >
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-red-600/90 hover:bg-red-500 text-white flex items-center justify-center shadow-[0_0_35px_rgba(239,68,68,0.4)] border border-red-400/30 backdrop-blur-xl transition-all group-hover:scale-110 active:scale-95">
              <PhoneOff className="w-7 h-7 sm:w-8 sm:h-8" />
            </div>
            <span className="text-xs sm:text-sm text-zinc-400 group-hover:text-red-400 font-semibold tracking-wide transition-colors">Decline</span>
          </button>

          <button
            onClick={handleAccept}
            className="flex flex-col items-center gap-3 group cursor-pointer"
          >
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-emerald-500 hover:bg-emerald-400 text-black flex items-center justify-center shadow-[0_0_40px_rgba(16,185,129,0.5)] border border-emerald-300/40 backdrop-blur-xl transition-all group-hover:scale-110 active:scale-95 animate-pulse">
              {isVideo ? <VideoIcon className="w-7 h-7 sm:w-8 sm:h-8" /> : <Phone className="w-7 h-7 sm:w-8 sm:h-8" />}
            </div>
            <span className="text-xs sm:text-sm text-emerald-400 font-bold tracking-wide">Accept</span>
          </button>
        </div>
      </div>
    );
  }

  // Active or Outgoing Call Screen
  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 bg-zinc-950 flex flex-col items-center justify-between p-4 sm:p-6 overflow-hidden select-none"
    >
      {/* Audio element for remote sound in both voice and video calls */}
      <audio ref={remoteAudioRef} autoPlay playsInline />

      {/* Top Header Bar */}
      <div className="w-full max-w-4xl flex items-center justify-between z-20">
        <div className="flex items-center gap-3">
          <div className={`w-3 h-3 rounded-full ${callStatus === 'accepted' ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500 animate-ping'}`}></div>
          <div>
            <h2 className="text-white font-semibold text-base sm:text-lg flex items-center gap-2">
              {otherUser?.name || 'Contact'}
              <span className="text-xs px-2 py-0.5 rounded bg-zinc-800 text-zinc-300 font-normal border border-zinc-700">
                {isVideo ? 'HD Video' : 'HD Voice'}
              </span>
            </h2>
            <p className="text-xs text-zinc-400">
              {callStatus === 'ringing'
                ? 'Ringing...'
                : callStatus === 'connecting'
                ? 'Establishing secure link...'
                : callStatus === 'accepted'
                ? `Connected • ${formatDuration(callDuration)}`
                : callStatus === 'declined'
                ? 'Call Declined'
                : callStatus === 'ended'
                ? 'Call Ended'
                : callStatus === 'missed'
                ? 'Call Missed'
                : callStatus}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2 text-xs text-zinc-400 bg-zinc-900/80 border border-zinc-800 px-3 py-1.5 rounded-full">
            <Shield className="w-3.5 h-3.5 text-emerald-400" />
            P2P Encrypted WebRTC
          </div>
          <button
            onClick={toggleFullscreen}
            className="w-8 h-8 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center border border-zinc-800 transition-colors"
            title="Toggle Fullscreen"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {isSimulated && (
        <div className="w-full max-w-4xl mt-2 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center justify-between gap-2 z-20 flex-wrap">
          <div className="flex items-center gap-1.5 min-w-0">
            <Camera className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Virtual avatar stream is active while browser camera/microphone permissions are pending.</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleRetryHardware}
              disabled={upgradingMedia}
              className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-semibold text-[11px] border border-emerald-500/40 transition-colors inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>{upgradingMedia ? 'Accessing Camera...' : 'Enable Real Camera'}</span>
            </button>
            <button
              onClick={handleCopyDirectLink}
              className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-medium text-[11px] border border-zinc-700 transition-colors inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{linkCopied ? 'Link Copied!' : 'Copy Direct Link'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Video / Voice View Stage */}
      <div className="relative w-full max-w-4xl flex-1 my-3 flex items-center justify-center rounded-3xl overflow-hidden bg-zinc-900/90 border border-zinc-800 shadow-2xl">
        {isVideo ? (
          <div className="relative w-full h-full flex items-center justify-center bg-black">
            {/* Remote Peer Video Stream */}
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className="w-full h-full object-contain bg-zinc-950"
            />

            {/* Outgoing Ringing / Connecting State Overlay (disappears immediately upon 'accepted') */}
            {(callStatus === 'ringing' || callStatus === 'connecting') && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/75 backdrop-blur-md z-10 p-6">
                <div className="relative mb-6">
                  <div className="w-24 h-24 rounded-full border-4 border-emerald-500/20 border-t-emerald-500 animate-spin"></div>
                  <img
                    src={otherUser?.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${otherUser?.username || 'user'}`}
                    alt={otherUser?.name || 'Contact'}
                    className="w-16 h-16 rounded-full object-cover absolute top-4 left-4 border-2 border-emerald-500 shadow-lg"
                  />
                </div>
                <h3 className="text-xl font-bold text-white mb-1">{otherUser?.name}</h3>
                <p className="text-sm text-zinc-400 mb-3">@{otherUser?.username || 'contact'}</p>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold">
                  <div className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></div>
                  {callStatus === 'ringing' ? 'Calling (Ringing phone...)' : 'Connecting encrypted stream...'}
                </div>
              </div>
            )}

            {/* Call Ended / Declined Banner */}
            {(callStatus === 'ended' || callStatus === 'declined') && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/85 backdrop-blur-md z-30 p-6">
                <div className="w-16 h-16 rounded-full bg-red-500/20 border border-red-500/40 text-red-400 flex items-center justify-center mb-4">
                  <PhoneOff className="w-8 h-8" />
                </div>
                <h3 className="text-xl font-bold text-white mb-1">
                  {callStatus === 'declined' ? 'Call Declined' : 'Call Ended'}
                </h3>
                <p className="text-sm text-zinc-400">Disconnecting session...</p>
              </div>
            )}

            {/* Local Video Picture-in-Picture (PiP) */}
            <div className="absolute bottom-4 right-4 w-32 sm:w-48 aspect-video rounded-2xl overflow-hidden border-2 border-zinc-700/80 shadow-2xl bg-zinc-900 z-20 group">
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className="w-full h-full object-cover scale-x-[-1]"
              />
              <div className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/60 text-[10px] font-medium text-zinc-300 backdrop-blur-sm pointer-events-none">
                You
              </div>
              {isVideoOff && (
                <div className="absolute inset-0 bg-zinc-900/95 flex flex-col items-center justify-center text-zinc-400 text-xs gap-1 font-medium">
                  <VideoOff className="w-5 h-5 text-zinc-500" />
                  <span>Camera Off</span>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Voice Call Audio Visualizer Graphic */
          <div className="flex flex-col items-center justify-center gap-6 p-6">
            <div className="relative">
              <div className="absolute -inset-6 rounded-full bg-emerald-500/10 animate-ping"></div>
              <div className="absolute -inset-3 rounded-full bg-emerald-500/20 animate-pulse"></div>
              <img
                src={otherUser?.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${otherUser?.username || 'user'}`}
                alt={otherUser?.name || 'Caller'}
                className="w-32 h-32 rounded-full object-cover border-4 border-emerald-500 relative z-10 shadow-2xl"
              />
            </div>

            <div className="text-center">
              <h3 className="text-2xl font-bold text-white mb-1">{otherUser?.name}</h3>
              <p className="text-zinc-400 text-sm">@{otherUser?.username || 'contact'}</p>
            </div>

            <div className="flex items-center gap-1.5 h-12">
              {[...Array(14)].map((_, i) => (
                <div
                  key={i}
                  className="w-1.5 bg-emerald-500 rounded-full transition-all duration-150"
                  style={{
                    height: `${callStatus === 'accepted' ? 14 + ((i * 11 + callDuration * 7) % 32) : 8}px`,
                    opacity: callStatus === 'accepted' ? 0.9 : 0.4
                  }}
                ></div>
              ))}
            </div>

            <div className="text-emerald-400 font-mono text-base sm:text-lg font-semibold tracking-wider">
              {callStatus === 'accepted'
                ? `In Call • ${formatDuration(callDuration)}`
                : callStatus === 'ringing'
                ? 'Ringing...'
                : callStatus === 'connecting'
                ? 'Connecting HD audio...'
                : callStatus}
            </div>
          </div>
        )}
      </div>

      {/* In-Call Controls Bar */}
      <div className="w-full max-w-md flex items-center justify-center gap-4 bg-zinc-900/90 border border-zinc-800 p-4 rounded-3xl shadow-2xl z-20 backdrop-blur-md">
        <button
          onClick={handleToggleMute}
          className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all ${
            isMuted ? 'bg-red-500 text-white shadow-lg shadow-red-500/30' : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
          }`}
          title={isMuted ? 'Unmute Microphone' : 'Mute Microphone'}
        >
          {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        {isVideo && (
          <button
            onClick={handleToggleVideo}
            className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all ${
              isVideoOff ? 'bg-red-500 text-white shadow-lg shadow-red-500/30' : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
            }`}
            title={isVideoOff ? 'Turn Camera On' : 'Turn Camera Off'}
          >
            {isVideoOff ? <VideoOff className="w-5 h-5" /> : <VideoIcon className="w-5 h-5" />}
          </button>
        )}

        <button
          onClick={handleEnd}
          className="px-6 h-12 rounded-2xl bg-red-600 hover:bg-red-500 text-white font-semibold flex items-center gap-2 shadow-lg shadow-red-600/30 transition-all active:scale-95"
        >
          <PhoneOff className="w-5 h-5" />
          <span>End Call</span>
        </button>
      </div>
    </div>
  );
}
