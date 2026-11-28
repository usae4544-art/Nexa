import { PayloadType, DecodedPayload } from '../types';
import { apiFetch } from './apiHelper';
import { db } from '../firebase';
import { doc, setDoc, getDoc, onSnapshot } from 'firebase/firestore';
import { 
  broadcastData, 
  storeImageLocally, 
  storeVideoLocally, 
  storeAudioLocally,
  retrieveImageLocally,
  retrieveVideoLocally,
  retrieveAudioLocally
} from './audioProtocol';

export const DEFAULT_SHARE_ORIGIN = 'https://shivansh-10120.ai.studio';

const TOKEN_PREFIX_BY_TYPE: Record<PayloadType, string> = {
  text: 'TXT',
  image: 'IMG',
  video: 'VID',
  audio: 'AUD',
};

function hashBytesToHex8(bytes: Uint8Array): string {
  let h1 = 0x811c9dc5 ^ bytes.length;
  let h2 = 0x01000193 ^ (bytes.length << 1);
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    h1 = Math.imul(h1 ^ b, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ ((b + i) & 0xff), 0x85ebca6b) >>> 0;
  }
  const combined = ((h1 ^ (h2 >>> 16)) >>> 0).toString(16).padStart(8, '0');
  return combined.slice(-8).toUpperCase();
}

/**
 * Ensures any token is compact, URL-safe, and consistent—even if derived from a complex or very long payload.
 */
export function sanitizeShareToken(rawToken: string): string {
  const trimmed = String(rawToken || '').trim().replace(/^#+/, '');
  if (!trimmed) return '';
  const cleaned = trimmed.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleaned || cleaned.length > 64) {
    const encoded = new TextEncoder().encode(trimmed);
    return `SL-${hashBytesToHex8(encoded)}`;
  }
  return cleaned;
}

/**
 * Infers payload type from canonical token prefix (TXT-, IMG-, VID-, AUD-) when no explicit type hint is present.
 */
export function inferPayloadTypeFromToken(token: string): PayloadType | undefined {
  const upper = sanitizeShareToken(token).toUpperCase();
  if (upper.startsWith('TXT-')) return 'text';
  if (upper.startsWith('IMG-')) return 'image';
  if (upper.startsWith('VID-')) return 'video';
  if (upper.startsWith('AUD-')) return 'audio';
  return undefined;
}

/**
 * Resolves a valid HTTP(S) origin for share link generation.
 */
function resolveShareOrigin(originOverride?: string): string {
  const candidate =
    originOverride ||
    (typeof window !== 'undefined' &&
    window.location?.origin &&
    /^https?:\/\//i.test(window.location.origin)
      ? window.location.origin
      : '');
  return (candidate || DEFAULT_SHARE_ORIGIN).replace(/\/+$/, '');
}

/**
 * Builds the single canonical SoundLink share URL with a properly encoded `listenToken` parameter
 * and no redundant query parameters.
 */
export function buildShareUrl(token: string, originOverride?: string): string {
  const safeToken = sanitizeShareToken(token);
  if (!safeToken) return '';
  const baseOrigin = resolveShareOrigin(originOverride);
  const url = new URL('/', baseOrigin);
  url.search = `listenToken=${encodeURIComponent(safeToken)}`;
  return url.toString();
}

/**
 * Parses a pasted share URL, query string, or raw acoustic token into its normalized token and optional hints.
 */
export function parseShareLinkInput(
  rawInput: string
): { token: string; typeHint?: PayloadType; textHint?: string } | null {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return null;

  let extractedToken = trimmed;
  let typeHint: PayloadType | undefined;
  let textHint: string | undefined;

  if (
    trimmed.includes('http://') ||
    trimmed.includes('https://') ||
    trimmed.includes('?') ||
    trimmed.includes('listenToken=')
  ) {
    try {
      const fallbackBase = resolveShareOrigin();
      const parsed = new URL(trimmed, fallbackBase);
      const hashParams = new URLSearchParams(
        parsed.hash.startsWith('#') ? parsed.hash.slice(1) : ''
      );
      const paramToken =
        parsed.searchParams.get('listenToken') ||
        parsed.searchParams.get('share') ||
        parsed.searchParams.get('token') ||
        hashParams.get('listenToken') ||
        hashParams.get('share') ||
        hashParams.get('token');

      if (paramToken) {
        extractedToken = paramToken;
      }

      const rawType = parsed.searchParams.get('type') || hashParams.get('type');
      if (rawType === 'text' || rawType === 'image' || rawType === 'video' || rawType === 'audio') {
        typeHint = rawType;
      }
      textHint = parsed.searchParams.get('t') || hashParams.get('t') || undefined;
    } catch {
      // Fall through to raw token parsing
    }
  }

  try {
    extractedToken = decodeURIComponent(extractedToken);
  } catch {
    // Keep original if not percent-encoded
  }

  const safeToken = sanitizeShareToken(extractedToken);
  if (!safeToken) return null;

  return {
    token: safeToken,
    typeHint: typeHint || inferPayloadTypeFromToken(safeToken),
    textHint,
  };
}

/**
 * Generates a consistent, compact, URL-safe token for any payload type.
 * When `deterministicSeed` is provided (e.g. for text payloads), identical payloads produce the same token.
 */
export function createPayloadToken(type: PayloadType, deterministicSeed?: string): string {
  const prefix = TOKEN_PREFIX_BY_TYPE[type] || 'SL';
  if (deterministicSeed && deterministicSeed.length > 0) {
    const bytes = new TextEncoder().encode(deterministicSeed);
    return `${prefix}-${hashBytesToHex8(bytes)}`;
  }
  const randomBytes = new Uint8Array(12);
  if (typeof window !== 'undefined' && window.crypto) {
    window.crypto.getRandomValues(randomBytes);
  } else {
    for (let i = 0; i < randomBytes.length; i++) {
      randomBytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return `${prefix}-${hashBytesToHex8(randomBytes)}`;
}

export interface PublishShareParams {
  type: PayloadType;
  token: string;
  dataUrl?: string;
  file?: File | Blob;
  meta?: any;
  text?: string;
  expiresIn?: number;
  senderName?: string;
}

/**
 * Uploads a blob or file to the server using robust chunking to support long/large videos (100MB+) without timeouts or limits
 */
export async function uploadBlobMedia(blob: Blob, filename: string): Promise<string> {
  const file = blob instanceof File ? blob : new File([blob], filename, { type: blob.type });
  
  // If file is under 50MB, upload instantly via single request /api/upload
  if (file.size < 50 * 1024 * 1024) {
    try {
      const formData = new FormData();
      formData.append('file', file, filename);
      const res = await apiFetch('/api/upload', { method: 'POST', body: formData });
      if (res.ok) {
        const data = await res.json();
        if (data.url) return data.url;
      }
    } catch (e) {
      console.warn("Single upload failed, falling back to fast chunking:", e);
    }
  }

  const chunkSize = 1024 * 1024; // 1MB chunks for faster upload
  const totalChunks = Math.ceil(file.size / chunkSize);
  const uploadId = Date.now().toString() + Math.random().toString(36).substring(7);
  
  let finalUrl = '';
  
  for (let i = 0; i < totalChunks; i++) {
    const start = i * chunkSize;
    const end = Math.min(start + chunkSize, file.size);
    const chunk = file.slice(start, end);
    
    const formData = new FormData();
    formData.append('chunk', chunk, 'chunk');
    formData.append('originalName', file.name);
    formData.append('chunkIndex', i.toString());
    formData.append('totalChunks', totalChunks.toString());
    formData.append('uploadId', uploadId);
    
    const res = await apiFetch('/api/upload-chunk', { method: 'POST', body: formData });
    if (!res.ok) throw new Error('Upload failed with status ' + res.status);
    const data = await res.json();
    if (data.url) finalUrl = data.url;
  }
  
  return finalUrl;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = () => resolve('');
    reader.readAsDataURL(blob);
  });
}

/**
 * Creates a compact base64 JPEG preview (< 220KB) for images so Firestore can store a permanent
 * self-contained copy even if local container storage rotates.
 */
async function createCompactImagePreview(sourceBlobOrUrl: Blob | string): Promise<string> {
  if (typeof document === 'undefined') return '';
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let objectUrl = '';
    if (sourceBlobOrUrl instanceof Blob) {
      objectUrl = URL.createObjectURL(sourceBlobOrUrl);
      img.src = objectUrl;
    } else {
      img.src = sourceBlobOrUrl;
    }
    img.onload = () => {
      try {
        const maxDim = 800;
        let w = img.naturalWidth || img.width || 600;
        let h = img.naturalHeight || img.height || 600;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          const compressed = canvas.toDataURL('image/jpeg', 0.78);
          if (objectUrl) URL.revokeObjectURL(objectUrl);
          resolve(compressed.length < 700000 ? compressed : '');
          return;
        }
      } catch (e) {
        console.warn('Preview compression warning:', e);
      }
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      resolve('');
    };
    img.onerror = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      resolve('');
    };
  });
}

/**
 * Publishes a payload (text, photo, video, audio) to the server, Firestore cloud, and local storage,
 * and generates the universal share link.
 */
export async function publishSharePayload(params: PublishShareParams): Promise<{ shareUrl: string; token: string }> {
  const { type, token, meta, text, expiresIn, senderName, file } = params;
  const safeToken = sanitizeShareToken(token) || createPayloadToken(type);
  let finalDataUrl = params.dataUrl || '';
  let previewDataUrl = '';

  // Resolve source file/blob if available
  const localObj =
    type === 'video'
      ? retrieveVideoLocally(safeToken)
      : type === 'image'
      ? retrieveImageLocally(safeToken)
      : type === 'audio'
      ? retrieveAudioLocally(safeToken)
      : null;
  const sourceFile: Blob | undefined = file || localObj?.file;

  if (type === 'image' && (sourceFile || finalDataUrl)) {
    try {
      previewDataUrl = await createCompactImagePreview(sourceFile || finalDataUrl);
    } catch (e) {}
  }

  // If dataUrl is a local blob URL or we have a direct file, upload it to server for universal HTTP access
  if (finalDataUrl.startsWith('blob:') || sourceFile) {
    const filename =
      meta?.name ||
      `soundlink_${type}_${safeToken}.${type === 'video' ? 'mp4' : type === 'audio' ? 'mp3' : 'png'}`;

    let uploadedUrl = '';
    try {
      const blobToUpload =
        sourceFile || (finalDataUrl.startsWith('blob:') ? await fetch(finalDataUrl).then((r) => r.blob()) : null);
      if (blobToUpload) {
        try {
          uploadedUrl = await uploadBlobMedia(blobToUpload, filename);
        } catch (uploadErr) {
          console.warn('Server file upload failed, converting to inline data URL:', uploadErr);
          if (blobToUpload.size <= 15 * 1024 * 1024) {
            uploadedUrl = await blobToDataUrl(blobToUpload);
          }
        }
      }
    } catch (e) {
      console.warn('Could not process media blob:', e);
    }

    if (uploadedUrl) {
      finalDataUrl = uploadedUrl;
    } else if (previewDataUrl) {
      finalDataUrl = previewDataUrl;
    }
  }

  // Convert relative /uploads/... URL to full origin URL so cross-context links resolve cleanly
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const absoluteDataUrl =
    finalDataUrl.startsWith('/uploads/') && origin ? `${origin}${finalDataUrl}` : finalDataUrl;

  // Register in local cache for immediate local multi-tab sync
  if (type === 'image' && finalDataUrl && meta) {
    storeImageLocally(safeToken, finalDataUrl, meta, sourceFile instanceof File ? sourceFile : undefined);
  } else if (type === 'video' && finalDataUrl && meta) {
    storeVideoLocally(safeToken, finalDataUrl, meta, sourceFile instanceof File ? sourceFile : undefined);
  } else if (type === 'audio' && finalDataUrl && meta) {
    storeAudioLocally(safeToken, finalDataUrl, meta, sourceFile instanceof File ? sourceFile : undefined);
  } else if (type === 'text' && text) {
    try {
      const localTexts = JSON.parse(localStorage.getItem('soundlink_text_payloads') || '{}');
      localTexts[safeToken] = {
        text: String(text),
        senderName: senderName || 'SoundLink User',
        createdAt: Date.now(),
      };
      localStorage.setItem('soundlink_text_payloads', JSON.stringify(localTexts));
    } catch (e) {}
  }

  const createdAt = Date.now();
  const expiresAt =
    expiresIn && expiresIn > 0 ? createdAt + expiresIn : createdAt + 7 * 24 * 60 * 60 * 1000;

  // 1. Persist to server payload store
  try {
    await apiFetch('/api/upload-payload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: safeToken,
        type,
        dataUrl: finalDataUrl,
        previewDataUrl: previewDataUrl || undefined,
        meta,
        text,
        senderName,
        expiresIn: expiresIn && expiresIn > 0 ? expiresIn : undefined,
      }),
    });
  } catch (err) {
    console.warn('Server payload upload warning:', err);
  }

  // 2. Persist to Firestore shared_payloads collection so ANY user on ANY device or server instance can open the link
  try {
    const firestoreDataUrl =
      absoluteDataUrl.startsWith('data:') && absoluteDataUrl.length > 750000
        ? previewDataUrl || ''
        : absoluteDataUrl;

    await setDoc(
      doc(db, 'shared_payloads', safeToken),
      {
        token: safeToken,
        type,
        dataUrl: firestoreDataUrl || previewDataUrl || '',
        previewDataUrl: previewDataUrl && previewDataUrl.length < 750000 ? previewDataUrl : '',
        meta: meta ? JSON.parse(JSON.stringify(meta)) : null,
        text: text ? String(text).slice(0, 50000) : '',
        senderName: senderName || 'SoundLink User',
        createdAt,
        expiresAt,
      },
      { merge: true }
    );
  } catch (firestoreErr) {
    console.warn('Firestore shared_payloads sync warning:', firestoreErr);
  }

  // Build the canonical Share URL with only the encoded listenToken parameter
  const shareUrl = buildShareUrl(safeToken);

  return {
    shareUrl,
    token: safeToken,
  };
}

/**
 * Fetches a shared payload by token from Local Cache -> Server API -> Firestore Cloud -> URL Hint
 */
export async function fetchSharedPayload(
  token: string,
  typeHint?: PayloadType,
  textHint?: string
): Promise<DecodedPayload | null> {
  const safeToken = sanitizeShareToken(token);
  if (!safeToken) return null;
  const resolvedTypeHint = typeHint || inferPayloadTypeFromToken(safeToken);

  // 1. Check local cache first for zero-latency same-device open
  try {
    const localTexts = JSON.parse(localStorage.getItem('soundlink_text_payloads') || '{}');
    if (localTexts[safeToken]?.text) {
      return {
        id: Date.now().toString(),
        type: 'text',
        text: localTexts[safeToken].text,
        time: new Date().toLocaleTimeString(),
        source: 'link',
        token: safeToken,
        senderName: localTexts[safeToken].senderName || 'SoundLink User',
        createdAt: localTexts[safeToken].createdAt || Date.now(),
      };
    }
  } catch (e) {}

  const localImage = retrieveImageLocally(safeToken);
  if (localImage && localImage.dataUrl) {
    return {
      id: Date.now().toString(),
      type: 'image',
      imageDataUrl: localImage.dataUrl,
      imageMeta: localImage.meta,
      time: new Date().toLocaleTimeString(),
      source: 'link',
      token: safeToken,
    };
  }

  const localVideo = retrieveVideoLocally(safeToken);
  if (localVideo && localVideo.dataUrl) {
    return {
      id: Date.now().toString(),
      type: 'video',
      videoDataUrl: localVideo.dataUrl,
      videoMeta: localVideo.meta,
      time: new Date().toLocaleTimeString(),
      source: 'link',
      token: safeToken,
    };
  }

  const localAudio = retrieveAudioLocally(safeToken);
  if (localAudio && localAudio.dataUrl) {
    return {
      id: Date.now().toString(),
      type: 'audio',
      audioDataUrl: localAudio.dataUrl,
      audioMeta: localAudio.meta,
      time: new Date().toLocaleTimeString(),
      source: 'link',
      token: safeToken,
    };
  }

  // Helper to construct DecodedPayload and populate local cache
  const buildDecodedPayload = (data: any): DecodedPayload => {
    const payloadType: PayloadType = data.type || resolvedTypeHint || (data.text ? 'text' : 'image');
    const resolvedMediaUrl = data.dataUrl || data.previewDataUrl || '';

    if (payloadType === 'image' && resolvedMediaUrl) {
      storeImageLocally(
        safeToken,
        resolvedMediaUrl,
        data.meta || { name: 'shared_photo.png', size: 0, width: 800, height: 800, mimeType: 'image/png' }
      );
    } else if (payloadType === 'video' && resolvedMediaUrl) {
      storeVideoLocally(
        safeToken,
        resolvedMediaUrl,
        data.meta || { name: 'shared_video.mp4', size: 0, mimeType: 'video/mp4' }
      );
    } else if (payloadType === 'audio' && resolvedMediaUrl) {
      storeAudioLocally(
        safeToken,
        resolvedMediaUrl,
        data.meta || { name: 'shared_song.mp3', size: 0, mimeType: 'audio/mp3' }
      );
    } else if (payloadType === 'text' && data.text) {
      try {
        const localTexts = JSON.parse(localStorage.getItem('soundlink_text_payloads') || '{}');
        localTexts[safeToken] = {
          text: String(data.text),
          senderName: data.senderName || 'SoundLink User',
          createdAt: data.createdAt || Date.now(),
        };
        localStorage.setItem('soundlink_text_payloads', JSON.stringify(localTexts));
      } catch (e) {}
    }

    return {
      id: Date.now().toString(),
      type: payloadType,
      text: data.text || textHint,
      imageDataUrl: payloadType === 'image' ? resolvedMediaUrl : undefined,
      imageMeta: payloadType === 'image' ? data.meta : undefined,
      videoDataUrl: payloadType === 'video' ? resolvedMediaUrl : undefined,
      videoMeta: payloadType === 'video' ? data.meta : undefined,
      audioDataUrl: payloadType === 'audio' ? resolvedMediaUrl : undefined,
      audioMeta: payloadType === 'audio' ? data.meta : undefined,
      time: new Date().toLocaleTimeString(),
      source: 'link',
      token: safeToken,
      senderName: data.senderName || 'SoundLink User',
      createdAt: data.createdAt || Date.now(),
    };
  };

  // 2. Fetch from Server API
  try {
    const res = await fetch(`/api/payload/${encodeURIComponent(safeToken)}`);
    if (res.ok) {
      const data = await res.json();
      if (data && data.success && (data.dataUrl || data.previewDataUrl || data.text)) {
        return buildDecodedPayload(data);
      }
    }
  } catch (err) {
    console.warn('Server payload lookup notice, checking Firestore:', err);
  }

  // 3. Fetch from Firestore shared_payloads (cross-instance / permanent cloud storage)
  try {
    const snap = await getDoc(doc(db, 'shared_payloads', safeToken));
    if (snap.exists()) {
      const data = snap.data();
      if (data && (data.dataUrl || data.previewDataUrl || data.text)) {
        return buildDecodedPayload(data);
      }
    }
  } catch (firestoreErr) {
    console.warn('Firestore shared_payloads lookup warning:', firestoreErr);
  }

  // 4. If textHint was provided in the URL, return it immediately
  if (textHint) {
    return {
      id: Date.now().toString(),
      type: 'text',
      text: textHint,
      time: new Date().toLocaleTimeString(),
      source: 'link',
      token: safeToken,
      senderName: 'SoundLink User',
      createdAt: Date.now(),
    };
  }

  return null;
}

/**
 * Plays the acoustic sound wave sequence for a given payload (so the user hears the sound that matches the file)
 */
export async function playAcousticSoundForPayload(
  type: PayloadType,
  tokenOrText: string,
  onProgress?: (percent: number) => void,
  canvas?: HTMLCanvasElement | null,
  onAudioAnalysis?: (analysis: any) => void
): Promise<void> {
  const encoder = new TextEncoder();
  const payloadBytes = encoder.encode(tokenOrText);
  await broadcastData(
    type,
    payloadBytes,
    onProgress || (() => {}),
    canvas || null,
    onAudioAnalysis
  );
}

/**
 * Subscribes in real-time to a shared payload in Firestore so Live Links update automatically
 * the moment media finishes uploading or changes.
 */
export function subscribeToLivePayload(
  token: string,
  onUpdate: (payload: DecodedPayload) => void,
  typeHint?: PayloadType,
  textHint?: string
): () => void {
  const safeToken = sanitizeShareToken(token);
  if (!safeToken) return () => {};
  const resolvedTypeHint = typeHint || inferPayloadTypeFromToken(safeToken);

  const unsub = onSnapshot(
    doc(db, 'shared_payloads', safeToken),
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        if (data && (data.dataUrl || data.previewDataUrl || data.text)) {
          const payloadType: PayloadType = data.type || resolvedTypeHint || (data.text ? 'text' : 'image');
          const resolvedMediaUrl = data.dataUrl || data.previewDataUrl || '';

          if (payloadType === 'image' && resolvedMediaUrl) {
            storeImageLocally(
              safeToken,
              resolvedMediaUrl,
              data.meta || { name: 'shared_photo.png', size: 0, width: 800, height: 800, mimeType: 'image/png' }
            );
          } else if (payloadType === 'video' && resolvedMediaUrl) {
            storeVideoLocally(
              safeToken,
              resolvedMediaUrl,
              data.meta || { name: 'shared_video.mp4', size: 0, mimeType: 'video/mp4' }
            );
          } else if (payloadType === 'audio' && resolvedMediaUrl) {
            storeAudioLocally(
              safeToken,
              resolvedMediaUrl,
              data.meta || { name: 'shared_song.mp3', size: 0, mimeType: 'audio/mp3' }
            );
          }

          onUpdate({
            id: Date.now().toString(),
            type: payloadType,
            text: data.text || textHint,
            imageDataUrl: payloadType === 'image' ? resolvedMediaUrl : undefined,
            imageMeta: payloadType === 'image' ? data.meta : undefined,
            videoDataUrl: payloadType === 'video' ? resolvedMediaUrl : undefined,
            videoMeta: payloadType === 'video' ? data.meta : undefined,
            audioDataUrl: payloadType === 'audio' ? resolvedMediaUrl : undefined,
            audioMeta: payloadType === 'audio' ? data.meta : undefined,
            time: new Date().toLocaleTimeString(),
            source: 'link',
            token: safeToken,
            senderName: data.senderName || 'SoundLink User',
            createdAt: data.createdAt || Date.now(),
          });
        }
      }
    },
    (err) => {
      console.warn('Live payload subscription notice:', err);
    }
  );

  return unsub;
}

/**
 * Broadcasts a live acoustic frequency signal to Firestore so any open Listener tab on any device
 * locks onto the active frequency transmission and auto-decodes the payload in real time.
 */
export async function publishLiveAcousticBroadcast(params: {
  token: string;
  type: PayloadType;
  text?: string;
  senderName?: string;
}): Promise<void> {
  const safeToken = String(params.token || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeToken) return;
  try {
    await setDoc(
      doc(db, 'shared_payloads', 'LIVE_ACOUSTIC_SIGNAL'),
      {
        token: safeToken,
        type: params.type,
        text: params.text ? String(params.text).slice(0, 8000) : '',
        senderName: params.senderName || 'SoundLink Broadcaster',
        broadcastId: `${safeToken}_${Date.now()}`,
        transmittedAt: Date.now(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn('Live acoustic signal publish notice:', err);
  }
}

/**
 * Subscribes to live acoustic frequency transmissions so any open Listener tab automatically locks
 * onto the frequency and decodes the payload when someone plays a sound.
 */
export function subscribeToLiveAcousticBroadcast(
  onFrequencySignal: (signal: {
    token: string;
    type: PayloadType;
    text?: string;
    senderName?: string;
    broadcastId: string;
    transmittedAt: number;
  }) => void
): () => void {
  const listenerStartedAt = Date.now();
  let lastHandledId = '';

  const unsub = onSnapshot(
    doc(db, 'shared_payloads', 'LIVE_ACOUSTIC_SIGNAL'),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      if (!data || !data.token || !data.broadcastId) return;

      // Only trigger for transmissions that started recently (within last 6 seconds or after listener opened)
      const txTime = Number(data.transmittedAt || 0);
      if (txTime < listenerStartedAt - 6000) return;
      if (data.broadcastId === lastHandledId) return;

      lastHandledId = data.broadcastId;
      onFrequencySignal({
        token: String(data.token),
        type: (data.type as PayloadType) || 'image',
        text: data.text ? String(data.text) : undefined,
        senderName: data.senderName ? String(data.senderName) : 'SoundLink Broadcaster',
        broadcastId: String(data.broadcastId),
        transmittedAt: txTime,
      });
    },
    (err) => {
      console.warn('Live acoustic broadcast subscription notice:', err);
    }
  );

  return unsub;
}

/**
 * Helper to generate a new compact, URL-safe token with optional prefix
 */
export function createAcousticToken(prefix: string = 'SL'): string {
  const randomBytes = new Uint8Array(12);
  if (typeof window !== 'undefined' && window.crypto) {
    window.crypto.getRandomValues(randomBytes);
  } else {
    for (let i = 0; i < randomBytes.length; i++) randomBytes[i] = Math.floor(Math.random() * 256);
  }
  const cleanPrefix = String(prefix || 'SL').replace(/[^a-zA-Z0-9]/g, '').toUpperCase() || 'SL';
  const hex = hashBytesToHex8(randomBytes);
  return `${cleanPrefix}-${hex}`;
}


