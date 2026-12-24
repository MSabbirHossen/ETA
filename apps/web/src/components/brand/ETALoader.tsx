import React from "react";
import Image from "next/image";

export interface ETALoaderProps {
  size?: "sm" | "md" | "lg" | number;
  label?: string;
  className?: string;
}

/**
 * Official ETA Brand Animated Loader Component
 * Implements the brand sequence: chevrons expand -> arrow ascends -> skullcap settles.
 * Built-in prefers-reduced-motion support.
 */
export const ETALoader: React.FC<ETALoaderProps> = ({
  size = "md",
  label = "Loading...",
  className = "",
}) => {
  const pixelSize =
    typeof size === "number"
      ? size
      : size === "sm"
      ? 32
      : size === "lg"
      ? 96
      : 64;

  return (
    <div className={`flex flex-col items-center justify-center gap-3 ${className}`}>
      <div
        className="inline-flex items-center justify-center shrink-0"
        style={{ width: pixelSize, height: pixelSize }}
        role="status"
        aria-label={label}
      >
        <Image
          src="/brand/animation/eta-loader.svg"
          alt=""
          width={pixelSize}
          height={pixelSize}
          className="object-contain"
          unoptimized
          priority
        />
      </div>
      {label && size !== "sm" && (
        <span
          className="text-sm text-ink-2"
        >
          {label}
        </span>
      )}
    </div>
  );
};
