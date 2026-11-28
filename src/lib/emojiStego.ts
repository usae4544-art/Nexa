import { db } from '../firebase';
import { doc, setDoc, getDoc } from 'firebase/firestore';

/**
 * Zero-Width Steganography alphabet (4 invisible non-joiner Unicode characters representing 2 bits each: 00, 01, 10, 11).
 * Note: We intentionally exclude \u200D (Zero-Width Joiner) from the encoding alphabet so composite emojis
 * (like ❤️‍🔥, 👨‍💻, 🏳️‍🌈) are never broken or misidentified.
 */
const ZW_CHARS = ['\u200B', '\u200C', '\u2060', '\u2062'] as const;
const ZW_MARKER = '\uFEFF';

const ZW_MAP: Record<string, number> = {
  '\u200B': 0,
  '\u200C': 1,
  '\u2060': 2,
  '\u2062': 3,
  // Legacy support for previously encoded strings that used \u200D as 2 and \u2060 as 3
  '\u200D': 2,
};

export const POPULAR_SECRET_EMOJIS = [
  '❤️', '🔥', '🤫', '💎', '😎', '👑', '🌸', '🚀',
  '😘', '👻', '🎵', '✨', '🦋', '🌙', '⚡', '💌'
];

/**
 * Strips all invisible zero-width steganography payloads and characters to get the pure visible emoji/text.
 */
export function removeZeroWidthChars(input: string): string {
  if (!input) return '';
  // First remove any marker-wrapped stego blocks (including legacy \u200D blocks)
  const withoutBlocks = input.replace(/\uFEFF[\u200B\u200C\u200D\u2060\u2062]+\uFEFF/g, '');
  // Then remove stray stego characters while preserving \u200D inside real composite emojis
  return withoutBlocks.replace(/[\u200B\u200C\u2060\u2062\uFEFF]/g, '');
}

/**
 * Computes a short deterministic hash for a secret string so multiple different messages on the same emoji
 * can each have their own cloud record in addition to updating the latest emoji record.
 */
function hashSecretText(text: string): string {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).toUpperCase();
}

/**
 * Invisibly encodes any secret text message inside an emoji (or short string) using Zero-Width Steganography.
 * Visually, the returned string looks 100% like a normal single emoji, but carries the entire message inside it.
 * If the input emoji already had an older secret inside it, the old secret is stripped and cleanly replaced.
 */
export function encodeSecretInEmoji(emoji: string, secretText: string): string {
  const cleanEmoji = removeZeroWidthChars(emoji.trim()) || '🤫';
  const cleanSecret = removeZeroWidthChars(secretText).trim();
  if (!cleanSecret) return cleanEmoji;

  const encoder = new TextEncoder();
  const bytes = encoder.encode(cleanSecret);
  let hidden = '';

  for (let i = 0; i < bytes.length; i++) {
    const byte = bytes[i];
    const d0 = (byte >> 6) & 0b11;
    const d1 = (byte >> 4) & 0b11;
    const d2 = (byte >> 2) & 0b11;
    const d3 = byte & 0b11;
    hidden += ZW_CHARS[d0] + ZW_CHARS[d1] + ZW_CHARS[d2] + ZW_CHARS[d3];
  }

  // Update local vault for this emoji with the latest secret message
  try {
    const localMap = JSON.parse(localStorage.getItem('soundlink_emoji_secrets') || '{}');
    localMap[cleanEmoji] = {
      secret: cleanSecret,
      hash: hashSecretText(cleanSecret),
      updatedAt: Date.now(),
    };
    localStorage.setItem('soundlink_emoji_secrets', JSON.stringify(localMap));
  } catch (e) {}

  return `${cleanEmoji}${ZW_MARKER}${hidden}${ZW_MARKER}`;
}

export interface DecodedEmojiSecret {
  hasSecret: boolean;
  visibleEmoji: string;
  extraVisibleText?: string;
  secretMessage: string;
}

/**
 * Decodes a single zero-width sequence into a UTF-8 string.
 */
function decodeZeroWidthSequence(zwSeq: string): string {
  const hasNewAlphabet = zwSeq.includes('\u2062');
  const byteCount = Math.floor(zwSeq.length / 4);
  if (byteCount <= 0) return '';

  const bytes = new Uint8Array(byteCount);
  for (let i = 0; i < byteCount; i++) {
    const c0 = zwSeq[i * 4];
    const c1 = zwSeq[i * 4 + 1];
    const c2 = zwSeq[i * 4 + 2];
    const c3 = zwSeq[i * 4 + 3];

    const mapChar = (c: string): number => {
      if (hasNewAlphabet) {
        if (c === '\u200B') return 0;
        if (c === '\u200C') return 1;
        if (c === '\u2060') return 2;
        if (c === '\u2062') return 3;
        return 0;
      } else {
        // Legacy alphabet: ['\u200B', '\u200C', '\u200D', '\u2060']
        if (c === '\u200B') return 0;
        if (c === '\u200C') return 1;
        if (c === '\u200D') return 2;
        if (c === '\u2060') return 3;
        return ZW_MAP[c] ?? 0;
      }
    };

    const b0 = mapChar(c0);
    const b1 = mapChar(c1);
    const b2 = mapChar(c2);
    const b3 = mapChar(c3);
    bytes[i] = (b0 << 6) | (b1 << 4) | (b2 << 2) | b3;
  }

  try {
    const decoder = new TextDecoder('utf-8', { fatal: false });
    return decoder.decode(bytes).trim();
  } catch (e) {
    return '';
  }
}

/**
 * Splits visible text into the primary carrier emoji and any extra text the user typed alongside it.
 */
function splitCarrierAndExtraText(visibleText: string): { carrier: string; extra: string } {
  const trimmed = visibleText.trim();
  if (!trimmed) return { carrier: '🤫', extra: '' };

  // Use Intl.Segmenter if available to cleanly extract the first grapheme cluster (emoji)
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    try {
      const segmenter = new (Intl as any).Segmenter('en', { granularity: 'grapheme' });
      const segments = Array.from(segmenter.segment(trimmed)) as Array<{ segment: string }>;
      if (segments.length > 0) {
        const first = segments[0].segment;
        const rest = segments
          .slice(1)
          .map((s) => s.segment)
          .join('')
          .trim();
        return { carrier: first, extra: rest };
      }
    } catch (e) {}
  }

  const chars = Array.from(trimmed);
  const first = chars[0] || '🤫';
  const rest = chars.slice(1).join('').trim();
  return { carrier: first, extra: rest };
}

/**
 * Detects and decodes a hidden secret message from any string or emoji.
 * @param input The input string or emoji to inspect
 * @param allowVaultFallback If true (used in explicit Decoder input), falls back to local vault when a plain emoji is pasted
 */
export function decodeSecretFromEmoji(input: string, allowVaultFallback: boolean = false): DecodedEmojiSecret {
  if (!input) {
    return { hasSecret: false, visibleEmoji: '', secretMessage: '' };
  }

  const visibleText = removeZeroWidthChars(input).trim();
  const { carrier, extra } = splitCarrierAndExtraText(visibleText);

  // 1. Find all marker-wrapped zero-width blocks (\uFEFF...\uFEFF).
  // If a user pasted an emoji and re-encoded or combined blocks, take the LAST (most recent) valid block.
  const markerRegex = /\uFEFF([\u200B\u200C\u200D\u2060\u2062]{4,})\uFEFF/g;
  const matches = Array.from(input.matchAll(markerRegex));

  if (matches.length > 0) {
    for (let idx = matches.length - 1; idx >= 0; idx--) {
      const zwSeq = matches[idx][1];
      const decoded = decodeZeroWidthSequence(zwSeq);
      if (decoded) {
        return {
          hasSecret: true,
          visibleEmoji: carrier || '🤫',
          extraVisibleText: extra || undefined,
          secretMessage: decoded,
        };
      }
    }
  }

  // 2. Check for unwrapped contiguous stego sequence (at least 8 chars of non-joiner ZW chars)
  const rawMatch = input.match(/([\u200B\u200C\u2060\u2062]{8,})/);
  if (rawMatch && rawMatch[1]) {
    const decoded = decodeZeroWidthSequence(rawMatch[1]);
    if (decoded) {
      return {
        hasSecret: true,
        visibleEmoji: carrier || '🤫',
        extraVisibleText: extra || undefined,
        secretMessage: decoded,
      };
    }
  }

  // 3. Optional Fallback (ONLY when explicitly decoding a single emoji in the Decoder box):
  // If a platform stripped zero-width characters, check local vault for that single emoji.
  if (allowVaultFallback && visibleText && !extra && visibleText.length <= 12) {
    try {
      const localMap = JSON.parse(localStorage.getItem('soundlink_emoji_secrets') || '{}');
      if (localMap[visibleText]?.secret) {
        return {
          hasSecret: true,
          visibleEmoji: visibleText,
          secretMessage: localMap[visibleText].secret,
        };
      }
    } catch (e) {}
  }

  return {
    hasSecret: false,
    visibleEmoji: visibleText,
    secretMessage: '',
  };
}

/**
 * Saves an emoji secret mapping to Firestore shared_payloads so any user across devices can also resolve it.
 * Stores both a per-message hashed document AND updates the latest fallback document for that emoji.
 */
export async function syncEmojiSecretToCloud(emoji: string, secretText: string, senderName?: string): Promise<string> {
  const cleanEmoji = removeZeroWidthChars(emoji.trim()) || '🤫';
  const cleanSecret = removeZeroWidthChars(secretText).trim();
  if (!cleanSecret) return '';

  const hexCode = Array.from(cleanEmoji)
    .map((ch) => ch.codePointAt(0)?.toString(16) || '')
    .filter(Boolean)
    .join('_');
  const latestToken = `EMOJI_${hexCode}`;
  const specificToken = `EMOJI_${hexCode}_${hashSecretText(cleanSecret)}`;
  const now = Date.now();
  const payloadData = {
    type: 'text',
    emoji: cleanEmoji,
    text: cleanSecret,
    senderName: senderName || 'SoundLink User',
    createdAt: now,
    expiresAt: now + 7 * 24 * 60 * 60 * 1000,
  };

  try {
    await Promise.all([
      setDoc(doc(db, 'shared_payloads', latestToken), { ...payloadData, token: latestToken }, { merge: true }),
      setDoc(doc(db, 'shared_payloads', specificToken), { ...payloadData, token: specificToken }, { merge: true }),
    ]);
  } catch (e) {
    console.warn('Cloud emoji sync notice:', e);
  }
  return specificToken;
}

/**
 * Looks up a cloud-saved emoji secret if a plain emoji without zero-width chars is pasted in the Decoder.
 */
export async function fetchCloudEmojiSecret(emojiInput: string): Promise<string | null> {
  // First check if the input actually has zero-width chars embedded
  const direct = decodeSecretFromEmoji(emojiInput, false);
  if (direct.hasSecret && direct.secretMessage) {
    return direct.secretMessage;
  }

  const cleanEmoji = removeZeroWidthChars(emojiInput.trim());
  if (!cleanEmoji || cleanEmoji.length > 14) return null;
  const hexCode = Array.from(cleanEmoji)
    .map((ch) => ch.codePointAt(0)?.toString(16) || '')
    .filter(Boolean)
    .join('_');
  if (!hexCode) return null;
  const token = `EMOJI_${hexCode}`;

  try {
    const snap = await getDoc(doc(db, 'shared_payloads', token));
    if (snap.exists() && snap.data()?.text) {
      const cloudText = String(snap.data().text);
      // Also update local cache so it stays in sync with the latest cloud secret for this emoji
      try {
        const localMap = JSON.parse(localStorage.getItem('soundlink_emoji_secrets') || '{}');
        localMap[cleanEmoji] = {
          secret: cloudText,
          updatedAt: Date.now(),
        };
        localStorage.setItem('soundlink_emoji_secrets', JSON.stringify(localMap));
      } catch (e) {}
      return cloudText;
    }
  } catch (e) {}
  return null;
}
