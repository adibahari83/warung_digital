import { useEffect, useState } from 'react';
import { UtensilsCrossed } from 'lucide-react';
import { useResolvedImageUrl } from '../utils/mediaResolver';

interface MenuImageProps {
  src?: string;
  alt: string;
  className?: string;
}

export function MenuImage({ src, alt, className = '' }: MenuImageProps) {
  const resolvedSrc = useResolvedImageUrl(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  if (!resolvedSrc || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#EFECE6] text-[#6B6760] select-none ${className}`}
        aria-label={alt}
      >
        <UtensilsCrossed className="w-7 h-7 opacity-45 mb-2" strokeWidth={1.5} />
        <span className="text-xs font-medium px-4 text-center line-clamp-2 opacity-75">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
