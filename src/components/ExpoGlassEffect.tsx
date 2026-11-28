import React from 'react';

/**
 * ExpoGlassEffect - Componente universal de efeito vidro (Liquid Glass)
 * Usado especificamente para:
 * 1. BARRAS: Header, TabBar, BottomBar, ActionBars
 * 2. BOTÕES: Action Buttons, Toggle Buttons, Icon Buttons
 *
 * Compatível tanto com o ecossistema Web / Capacitor quanto documentado
 * para o módulo nativo `expo-glass-effect` em React Native (Expo).
 */

export interface ExpoGlassEffectProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'bar' | 'button' | 'card' | 'input';
  blurStrength?: 'subtle' | 'medium' | 'strong';
  glowBorder?: boolean;
  className?: string;
  children?: React.ReactNode;
}

export const ExpoGlassEffect: React.FC<ExpoGlassEffectProps> = ({
  variant = 'bar',
  blurStrength = 'strong',
  glowBorder = true,
  className = '',
  children,
  ...props
}) => {
  const getVariantStyles = () => {
    switch (variant) {
      case 'bar':
        return 'expo-glass-bar rounded-2xl border border-white/15 backdrop-blur-2xl bg-zinc-950/70 shadow-2xl';
      case 'button':
        return 'expo-glass-button rounded-xl border border-white/15 backdrop-blur-xl bg-zinc-800/60 hover:bg-zinc-700/80 active:scale-95 transition-all duration-200 cursor-pointer text-white shadow-lg';
      case 'card':
        return 'liquid-glass-card rounded-2xl border border-white/10 backdrop-blur-2xl bg-zinc-900/50 shadow-xl';
      case 'input':
        return 'liquid-glass-input rounded-xl border border-white/15 backdrop-blur-md bg-zinc-950/60 text-white placeholder-zinc-500 shadow-inner';
      default:
        return 'liquid-glass';
    }
  };

  const getGlow = () => {
    if (!glowBorder) return '';
    return variant === 'button'
      ? 'hover:border-emerald-500/40 hover:shadow-[0_0_20px_rgba(16,185,129,0.25)]'
      : 'border-white/15 hover:border-white/25';
  };

  return (
    <div
      className={`relative overflow-hidden ${getVariantStyles()} ${getGlow()} ${className}`}
      {...props}
    >
      {glowBorder && (
        <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/30 to-transparent pointer-events-none z-10" />
      )}
      {children}
    </div>
  );
};

export interface ExpoGlassButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  activeColor?: 'emerald' | 'amber' | 'blue' | 'purple';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  children?: React.ReactNode;
}

export const ExpoGlassButton: React.FC<ExpoGlassButtonProps> = ({
  active = false,
  activeColor = 'emerald',
  size = 'md',
  className = '',
  children,
  ...props
}) => {
  const sizeClasses = {
    sm: 'px-2.5 py-1.5 text-xs',
    md: 'px-4 py-2.5 text-sm',
    lg: 'px-6 py-3.5 text-base',
  };

  const activeStyles = active
    ? activeColor === 'emerald'
      ? 'bg-emerald-500/25 border-emerald-500/60 text-emerald-300 shadow-[0_0_25px_rgba(16,185,129,0.35)]'
      : activeColor === 'amber'
      ? 'bg-amber-500/25 border-amber-500/60 text-amber-300 shadow-[0_0_25px_rgba(245,158,11,0.35)]'
      : 'bg-zinc-800 text-white border-white/30'
    : 'bg-zinc-900/60 hover:bg-zinc-800/80 text-zinc-300 hover:text-white border-white/10 hover:border-white/25';

  return (
    <button
      className={`expo-glass-button relative overflow-hidden rounded-xl border backdrop-blur-xl transition-all duration-200 active:scale-95 font-medium flex items-center justify-center gap-2 shadow-lg ${sizeClasses[size]} ${activeStyles} ${className}`}
      {...props}
    >
      <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none z-10" />
      {children}
    </button>
  );
};

export interface ExpoGlassBarProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string;
  children?: React.ReactNode;
}

export const ExpoGlassBar: React.FC<ExpoGlassBarProps> = ({
  className = '',
  children,
  ...props
}) => {
  return (
    <div
      className={`expo-glass-bar relative overflow-hidden backdrop-blur-2xl bg-zinc-950/75 border border-white/15 shadow-[0_16px_40px_rgba(0,0,0,0.5)] ${className}`}
      {...props}
    >
      <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/35 to-transparent pointer-events-none z-10" />
      {children}
    </div>
  );
};
