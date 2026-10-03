// src/renderer/components/hub/analytics/UserAvatar.tsx
import React, { useState } from 'react';

export const GOOGLE_AVATAR_PALETTE = [
  '#4285F4', // Google Blue
  '#EA4335', // Google Red
  '#34A853', // Google Green
  '#FBBC05', // Google Amber/Yellow
  '#9334E6', // Google Purple
  '#00897B', // Google Teal
  '#E65100', // Google Deep Orange
  '#D81B60', // Google Pink
  '#1E88E5', // Google Light Blue
  '#43A047', // Google Dark Green
  '#5E35B1', // Google Deep Purple
  '#00ACC1', // Google Cyan
];

/**
 * Generates a deterministic Google-style avatar color based on user email/name.
 */
export function getGoogleAvatarColor(identifier?: string | null): string {
  if (!identifier || !identifier.trim()) return '#4285F4';
  const clean = identifier.trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = clean.charCodeAt(i) + ((hash << 5) - hash);
    hash = hash & hash;
  }
  const index = Math.abs(hash) % GOOGLE_AVATAR_PALETTE.length;
  return GOOGLE_AVATAR_PALETTE[index];
}

/**
 * Extracts initials from real user name:
 * - "Abdul Malik" -> "AM"
 * - "Abdul" -> "A"
 * - "abdul.malik@example.com" -> "AM"
 */
export function getUserInitial(
  name?: string | null,
  email?: string | null,
  username?: string | null
): string {
  const target =
    (name && name.trim()) ||
    (username && username.trim()) ||
    (email && email.split('@')[0].trim()) ||
    '';

  if (!target) return 'U';

  // Check if multiple whitespace-separated words exist (e.g. "Abdul Malik")
  const words = target.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const first = words[0].charAt(0).toUpperCase();
    const last = words[words.length - 1].charAt(0).toUpperCase();
    return `${first}${last}`;
  }

  if (words.length === 1) {
    const single = words[0];
    // Check if delimited by dot, underscore, or hyphen (e.g. "abdul.malik" or "abdul_malik")
    const subWords = single.split(/[._-]+/).filter(Boolean);
    if (subWords.length >= 2) {
      const first = subWords[0].charAt(0).toUpperCase();
      const last = subWords[subWords.length - 1].charAt(0).toUpperCase();
      return `${first}${last}`;
    }
    return single.charAt(0).toUpperCase();
  }

  return 'U';
}

/**
 * Resolves the display name according to the priority:
 * 1. displayName
 * 2. full_name
 * 3. username
 * 4. email username (prefix before @)
 * 5. Fallback
 */
export function getRealDisplayName(user?: {
  displayName?: string | null;
  full_name?: string | null;
  username?: string | null;
  email?: string | null;
} | null): string {
  if (!user) return 'User';
  if (user.displayName && user.displayName.trim()) return user.displayName.trim();
  if (user.full_name && user.full_name.trim()) return user.full_name.trim();
  if (user.username && user.username.trim()) return user.username.trim();
  if (user.email && user.email.trim()) {
    const prefix = user.email.split('@')[0].trim();
    if (prefix) return prefix;
    return user.email.trim();
  }
  return 'User';
}

export interface UserAvatarProps {
  avatarUrl?: string | null;
  name?: string | null;
  email?: string | null;
  username?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | number;
  className?: string;
  showOnlineDot?: boolean;
  isOnline?: boolean;
  border?: boolean;
  borderColor?: string;
  title?: string;
}

const SIZE_MAP: Record<string, { box: string; text: string; dot: string; px: number }> = {
  xs: { box: 'w-5 h-5', text: 'text-[9px]', dot: 'w-1.5 h-1.5', px: 20 },
  sm: { box: 'w-7 h-7', text: 'text-xs', dot: 'w-2 h-2', px: 28 },
  md: { box: 'w-10 h-10', text: 'text-sm', dot: 'w-2.5 h-2.5', px: 40 },
  lg: { box: 'w-12 h-12', text: 'text-base', dot: 'w-3 h-3', px: 48 },
  xl: { box: 'w-16 h-16', text: 'text-xl', dot: 'w-3.5 h-3.5', px: 64 },
};

export const UserAvatar: React.FC<UserAvatarProps> = ({
  avatarUrl,
  name,
  email,
  username,
  size = 'md',
  className = '',
  showOnlineDot = false,
  isOnline = false,
  border = true,
  borderColor,
  title,
}) => {
  const [hasError, setHasError] = useState(false);

  const initial = getUserInitial(name, email, username);
  const bgColor = getGoogleAvatarColor(email || name || username);

  const sizeConfig = typeof size === 'string' ? (SIZE_MAP[size] || SIZE_MAP.md) : null;
  const customStyle: React.CSSProperties = typeof size === 'number' ? { width: size, height: size } : {};
  const customTextStyle: React.CSSProperties = typeof size === 'number' ? { fontSize: Math.max(10, Math.floor(size * 0.42)) } : {};

  const displayTitle = title || name || email || username || 'User';
  const hasValidPhoto = Boolean(avatarUrl && avatarUrl.trim() && !hasError);

  return (
    <div className={`relative inline-block flex-shrink-0 select-none ${className}`} title={displayTitle}>
      <div
        className={`rounded-full overflow-hidden flex items-center justify-center font-bold text-white transition-transform ${
          sizeConfig ? sizeConfig.box : ''
        } ${border ? 'border' : ''}`}
        style={{
          ...customStyle,
          backgroundColor: hasValidPhoto ? '#1e1e1e' : bgColor,
          borderColor: borderColor || (hasValidPhoto ? 'rgba(255,255,255,0.15)' : 'rgba(255,255,255,0.2)'),
          boxShadow: hasValidPhoto ? '0 2px 8px rgba(0,0,0,0.3)' : `0 2px 8px ${bgColor}40`,
        }}
      >
        {hasValidPhoto ? (
          <img
            src={avatarUrl!}
            alt={displayTitle}
            className="w-full h-full object-cover"
            onError={() => setHasError(true)}
            loading="lazy"
          />
        ) : (
          <span
            className={`font-semibold tracking-normal text-white ${sizeConfig ? sizeConfig.text : ''}`}
            style={{
              ...customTextStyle,
              fontFamily: 'Inter, Roboto, system-ui, sans-serif',
              textShadow: '0 1px 2px rgba(0,0,0,0.3)',
            }}
          >
            {initial}
          </span>
        )}
      </div>

      {showOnlineDot && (
        <span
          className={`absolute bottom-0 right-0 rounded-full border-2 ${
            sizeConfig ? sizeConfig.dot : 'w-2.5 h-2.5'
          } ${
            isOnline
              ? 'bg-emerald-400 shadow-[0_0_6px_#4ade80]'
              : 'bg-zinc-600'
          }`}
          style={{ borderColor: 'var(--vsc-editor-background, #1e1e1e)' }}
        />
      )}
    </div>
  );
};

export default UserAvatar;
