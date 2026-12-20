import Link from "next/link";
import { BRAND_ASSETS, BRAND_NAME, BRAND_TAGLINE } from "@/lib/brand";

export type ShramvatiLogoVariant = "horizontal" | "full" | "mark";

export type ShramvatiLogoProps = {
  href?: string | null;
  variant?: ShramvatiLogoVariant;
  className?: string;
  imgClassName?: string;
  priority?: boolean;
};

const VARIANT_META: Record<
  ShramvatiLogoVariant,
  { src: string; width: number; height: number; alt: string; defaultImgClass: string }
> = {
  horizontal: {
    src: BRAND_ASSETS.horizontal,
    width: 772,
    height: 192,
    alt: BRAND_NAME,
    defaultImgClass: "h-8 w-auto sm:h-10",
  },
  full: {
    src: BRAND_ASSETS.full,
    width: 684,
    height: 663,
    alt: `${BRAND_NAME} — ${BRAND_TAGLINE}`,
    defaultImgClass: "h-36 w-auto sm:h-44",
  },
  mark: {
    src: BRAND_ASSETS.mark,
    width: 621,
    height: 621,
    alt: `${BRAND_NAME} symbol`,
    defaultImgClass: "size-8 sm:size-10",
  },
};

/**
 * Official SHRAMVATI logo component backed by transparent optimized PNG
 * variants derived from the official brand artwork.
 */
export function ShramvatiLogo({
  href = "/",
  variant = "horizontal",
  className = "",
  imgClassName = "",
  priority = false,
}: ShramvatiLogoProps) {
  const meta = VARIANT_META[variant];
  const image = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={meta.src}
      width={meta.width}
      height={meta.height}
      alt={meta.alt}
      draggable={false}
      decoding={priority ? "sync" : "async"}
      fetchPriority={priority ? "high" : "auto"}
      className={`block shrink-0 object-contain select-none ${meta.defaultImgClass} ${imgClassName}`}
    />
  );

  if (href === null) {
    return (
      <span className={`inline-flex shrink-0 items-center ${className}`}>
        {image}
      </span>
    );
  }

  return (
    <Link
      href={href}
      aria-label={`${BRAND_NAME} home`}
      className={`inline-flex shrink-0 cursor-pointer items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-plum focus-visible:ring-offset-2 ${className}`}
    >
      {image}
    </Link>
  );
}
