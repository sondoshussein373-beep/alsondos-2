interface LogoProps {
  variant?: "light" | "dark";
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
}

const LOGO_SRC = "/logo.png";
export function Logo({ variant = "light", size = "md", showWordmark = true }: LogoProps) {
  const width = size === "sm" ? "w-24" : size === "lg" ? "w-48" : "w-32";
  const alt = variant === "dark" ? "شعار سندس" : "شعار سندس";

  return (
    <div className="flex items-center gap-2" dir="rtl">
      <img src={LOGO_SRC} alt={alt} className={`${width} h-auto object-contain`} />
      {showWordmark && <span className="sr-only">سندس عسيري</span>}
    </div>
  );
}
