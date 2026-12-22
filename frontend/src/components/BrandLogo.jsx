import logoUrl from "../assets/briefready.svg";

const SIZE_MAP = {
  sm: { img: "h-7 w-7", text: "text-sm font-extrabold tracking-tight text-[#0a0a0a]" },
  md: { img: "h-9 w-9", text: "text-sm font-extrabold tracking-tight text-[#0a0a0a]" },
  lg: { img: "h-11 w-11", text: "text-base font-extrabold tracking-tight text-[#0a0a0a]" },
};

export default function BrandLogo({
  size = "md",
  showWordmark = true,
  className = "",
}) {
  const styles = SIZE_MAP[size] || SIZE_MAP.md;

  return (
    <span className={`inline-flex shrink-0 items-center gap-2 ${className}`}>
      <img
        src={logoUrl}
        alt="BriefReady"
        className={`${styles.img} shrink-0 object-contain`}
      />
      {showWordmark && <span className={styles.text}>BriefReady</span>}
    </span>
  );
}
