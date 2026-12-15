import React from 'react';

export interface GlowCardProps extends React.HTMLAttributes<HTMLDivElement> {
  glowColor?: 'gold' | 'emerald' | 'subtle';
  hoverEffect?: boolean;
  className?: string;
  children: React.ReactNode;
}

export const GlowCard: React.FC<GlowCardProps> = ({
  glowColor = 'gold',
  hoverEffect = true,
  className = '',
  children,
  ...props
}) => {
  const glowClasses = {
    gold: 'hover:border-[#E5A93C]/40 hover:shadow-[0_0_30px_-5px_rgba(229,169,60,0.2)]',
    emerald: 'hover:border-emerald-500/40 hover:shadow-[0_0_30px_-5px_rgba(16,185,129,0.2)]',
    subtle: 'hover:border-white/20 hover:shadow-[0_0_20px_-5px_rgba(255,255,255,0.1)]',
  }[glowColor];

  return (
    <div
      className={`relative bg-[#0E0E16]/90 backdrop-blur-md rounded-2xl border border-white/8 transition-[transform,border-color,box-shadow] duration-200 ${hoverEffect ? `sm:hover:-translate-y-1 ${glowClasses}` : ''} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};
