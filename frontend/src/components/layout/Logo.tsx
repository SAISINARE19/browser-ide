import { cn } from "@/lib/utils";

const LOGO_SRC =
  "https://customer-assets-m6fa6gv7.emergentagent.net/job_quick-run-88--9qgmgn2a/artifacts/3dfe23085a0fe923_LearnTrace%20AI%20Logo%20with%20Open%20Book.webp";

// The source file is 2000×667 with transparent padding; the box crops to the artwork (x 75–1954, y 118–614).
export default function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span
      className={cn("relative inline-block overflow-hidden", compact ? "h-8" : "h-10", className)}
      style={{ aspectRatio: compact ? "1 / 1" : "1879 / 496" }}
      data-testid="brand-logo"
    >
      <img
        src={LOGO_SRC}
        alt="LearnTrace AI"
        draggable={false}
        className="absolute max-w-none select-none"
        style={
          compact
            ? { height: "134%", left: "-14%", top: "-24%" }
            : { width: "106.44%", left: "-3.99%", top: "-23.79%" }
        }
        data-testid="brand-logo-image"
      />
    </span>
  );
}
