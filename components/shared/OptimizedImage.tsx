import type { ImgHTMLAttributes } from "react";
import Image, { type ImageProps } from "next/image";

type OptimizedImageProps = Omit<
  ImageProps,
  "src" | "alt" | "width" | "height"
> & {
  src: string;
  alt: string;
  width?: ImgHTMLAttributes<HTMLImageElement>["width"];
  height?: ImgHTMLAttributes<HTMLImageElement>["height"];
};

function shouldBypassNextOptimizer(src: string) {
  return !src.startsWith("/");
}

function normalizeDimension(value: OptimizedImageProps["width"]) {
  if (typeof value === "number") {
    return value;
  }

  if (typeof value === "string") {
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
  }

  return undefined;
}

export default function OptimizedImage({
  src,
  alt,
  fill,
  sizes,
  unoptimized,
  width,
  height,
  loading,
  decoding = "async",
  ...props
}: OptimizedImageProps) {
  const bypassOptimizer = unoptimized ?? shouldBypassNextOptimizer(src);
  const normalizedWidth = normalizeDimension(width);
  const normalizedHeight = normalizeDimension(height);

  if (fill) {
    return (
      <Image
        {...props}
        src={src}
        alt={alt}
        fill
        sizes={sizes ?? "100vw"}
        unoptimized={bypassOptimizer}
        loading={loading}
        decoding={decoding}
      />
    );
  }

  return (
    <Image
      {...props}
      src={src}
      alt={alt}
      width={normalizedWidth ?? 1200}
      height={normalizedHeight ?? 1200}
      sizes={sizes}
      unoptimized={bypassOptimizer}
      loading={loading ?? "lazy"}
      decoding={decoding}
    />
  );
}
