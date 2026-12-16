import type { LucideIcon } from "lucide-react";
import { useState } from "react";

import { cn } from "../lib/cn";

type ItemPhoto = { src: string; alt: string };

type ItemVisualProps = {
  icon: LucideIcon;
  name: string;
  photo?: ItemPhoto;
  iconSize?: number;
  className?: string;
};

export function ItemVisual({
  icon: Icon,
  name,
  photo,
  iconSize = 28,
  className,
}: ItemVisualProps) {
  const [failedPhotoSrc, setFailedPhotoSrc] = useState<string>();

  if (photo && photo.src !== failedPhotoSrc) {
    const markFailed = () => setFailedPhotoSrc(photo.src);
    const markFailedWhenAlreadyBroken = (image: HTMLImageElement | null) => {
      if (image?.complete && image.naturalWidth === 0) markFailed();
    };

    return (
      <img
        alt={photo.alt}
        className={cn("object-cover", className)}
        loading="lazy"
        onError={markFailed}
        ref={markFailedWhenAlreadyBroken}
        src={photo.src}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={cn(
        "flex items-center justify-center bg-surface-quiet",
        className,
      )}
      role="img"
    >
      <Icon aria-hidden="true" size={iconSize} />
    </div>
  );
}
