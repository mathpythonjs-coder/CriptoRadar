import { useState } from 'react';

export function CoinIcon({ image, base, size = 28 }: { image: string | null; base: string; size?: number }) {
  const [broken, setBroken] = useState(false);

  if (!image || broken) {
    return (
      <span
        style={{ width: size, height: size }}
        className="inline-flex shrink-0 items-center justify-center rounded-full bg-card-hover text-[11px] font-bold text-accent"
      >
        {base.slice(0, 3)}
      </span>
    );
  }

  return (
    <img
      src={image}
      alt={base}
      width={size}
      height={size}
      loading="lazy"
      onError={() => setBroken(true)}
      className="shrink-0 rounded-full"
    />
  );
}
