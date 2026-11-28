# SoundLink - Real-Time Acoustic Media & Social Messenger App

SoundLink is a high-performance mobile-first web and native hybrid application built with React, TypeScript, Tailwind CSS, Firebase, and Capacitor. It allows users to transmit high-resolution photos, videos, audio, and messages via acoustic sound waves or secure share links, along with real-time social chat and WebRTC voice/video calls.

---

## 🎨 UI/UX Design System & Glassmorphism Guidelines (For AI & Developers)

If you are an AI or developer building or cloning this app from this codebase, please strictly follow these design and styling rules to maintain the exact look and feel:

### 1. Color Palette & Background
- **Base Background**: `#09090b` (`bg-zinc-950`) with radial aurora ambient gradients:
  ```css
  background: radial-gradient(circle at 15% 15%, rgba(16, 185, 129, 0.12) 0%, transparent 45%),
              radial-gradient(circle at 85% 85%, rgba(59, 130, 246, 0.12) 0%, transparent 45%),
              radial-gradient(circle at 50% 50%, rgba(18, 18, 23, 1) 0%, #09090b 100%);
  background-attachment: fixed;
  ```
- **Accent Color**: Emerald (`emerald-500`, `#10b981`) and Cyan (`cyan-500`) with neon glowing text-shadows (`text-shadow-glow`).
- **Text Color**: Zinc (`zinc-100` for primary text, `zinc-400` for secondary descriptions).

### 2. Liquid Glassmorphism CSS Classes (`src/index.css`)
- **`.liquid-glass` / `.glass-panel`**:
  ```css
  background: rgba(24, 24, 27, 0.45);
  backdrop-filter: blur(30px) saturate(180%);
  -webkit-backdrop-filter: blur(30px) saturate(180%);
  border: 1px solid rgba(255, 255, 255, 0.12);
  box-shadow: 0 16px 40px 0 rgba(0, 0, 0, 0.45), inset 0 1px 0 0 rgba(255, 255, 255, 0.15);
  ```
- **`.glass-card` / `.liquid-glass-card`**:
  Frosted translucent cards with hover elevation and emerald border glow.
- **`.glass-input` / `.liquid-glass-input`**:
  Translucent inputs with emerald focus rings (`focus:border-emerald-500/80 focus:ring-4 focus:ring-emerald-500/20`).

### 3. Animations & Transitions
- **`animate-fade-in-up`**: Smooth modal and container entrance (`0.45s cubic-bezier(0.16, 1, 0.3, 1)`).
- **`animate-message-pop`**: Bouncy chat and message bubble pop-in (`0.38s cubic-bezier(0.34, 1.56, 0.64, 1)`).
- **`animate-float`**: Slow floating elements.

---

## 📱 Features & Architecture

1. **Acoustic Wave & Share Link Transmission**:
   - Send Mode: Convert media into acoustic frequency audio signals or secure shareable links.
   - Receive Mode: Decode acoustic frequencies via microphone or paste share tokens.
2. **Social Chat & Messaging**:
   - Real-time peer messaging, chat themes, friend requests, and profile customization.
3. **WebRTC Voice & Video Calling**:
   - Peer-to-peer audio/video calls with ringtones, vibration, and call permission modals.
4. **Mobile APK & WebView Optimizations**:
   - Configured with Capacitor (`@capacitor/android`, `@capacitor/app`) for native Android APK generation.
   - Hardware back button handling, safe-area-inset padding, and touch-action optimization.
5. **Authentication & Security**:
   - Custom username/password auth with Firestore sync and localStorage fallback.
   - Developer control panel and role-based permissions (`admin` / `developer`).

---

## 🤖 Building Android APK (Capacitor)

1. Build the web assets:
   ```bash
   npm run build
   ```
2. Sync with Capacitor Android:
   ```bash
   npx cap sync android
   ```
3. Open Android Studio to build APK:
   ```bash
   npx cap open android
   ```
