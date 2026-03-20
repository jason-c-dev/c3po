import React from 'react';

interface BadgeProps {
  children: React.ReactNode;
  color?: 'blue' | 'green' | 'purple' | 'amber' | 'red' | 'gray';
  size?: 'sm' | 'md';
}

const colorClasses: Record<NonNullable<BadgeProps['color']>, string> = {
  blue: 'bg-blue-900/50 text-blue-300 border-blue-800',
  green: 'bg-green-900/50 text-green-300 border-green-800',
  purple: 'bg-purple-900/50 text-purple-300 border-purple-800',
  amber: 'bg-amber-900/50 text-amber-300 border-amber-800',
  red: 'bg-red-900/50 text-red-300 border-red-800',
  gray: 'bg-surface-tertiary text-text-secondary border-border-secondary',
};

const sizeClasses: Record<NonNullable<BadgeProps['size']>, string> = {
  sm: 'px-2 py-0.5 text-xs',
  md: 'px-2.5 py-1 text-sm',
};

export default function Badge({ children, color = 'gray', size = 'sm' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center font-medium rounded-full border ${colorClasses[color]} ${sizeClasses[size]}`}
    >
      {children}
    </span>
  );
}
