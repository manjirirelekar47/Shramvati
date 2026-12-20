import { BRAND_ASSETS, BRAND_NAME } from "@/lib/brand";

export type ShramvatiMarkProps = {
  size?: number;
  className?: string;
  alt?: string;
};

/**
 * Official SHRAMVATI symbol-only mark (transparent PNG extracted directly
 * from the official artwork: three women, lotus petals with livelihood icons,
 * and supporting hands).
 */
export function ShramvatiMark({
  size = 40,
  className = "",
  alt = `${BRAND_NAME} symbol`,
}: ShramvatiMarkProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={BRAND_ASSETS.mark}
      width={size}
      height={size}
      alt={alt}
      draggable={false}
      style={{ width: size, height: size }}
      className={`inline-block shrink-0 object-contain select-none ${className}`}
    />
  );
}
