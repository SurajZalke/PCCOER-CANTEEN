import { useState } from 'react';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackIcon?: string;
  isAvatar?: boolean;
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackIcon = 'restaurant',
  isAvatar = false,
}: SafeImageProps) {
  const [failed, setFailed] = useState(!src);

  if (failed || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-light-surface-container to-light-surface-variant text-light-primary select-none ${className}`}
      >
        <span
          className={`material-symbols-outlined ${isAvatar ? 'text-[20px]' : 'text-[28px]'}`}
          aria-hidden="true"
        >
          {isAvatar ? 'person' : fallbackIcon}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
