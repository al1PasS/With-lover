import { Plus } from "@phosphor-icons/react";
import { memo } from "react";
import { useGlass } from "./useGlass";

const loadButton = () => import("./components/liquid-glass/glass-button");

export default memo(function RecordMomentButton({
  onRecord,
}: {
  onRecord: () => void;
}) {
  const onClick = () => onRecord();
  const label = "记录此刻";
  const icon = <Plus size={18} aria-hidden />;
  // Keep WebGL initialization separate from the entrance and navigation lens.
  const { glass, keepFallback } = useGlass(loadButton, true, 800);
  const GlassButton = glass?.default;

  return GlassButton ? (
    <GlassButton
      material="tinted"
      size="lg"
      className="hero-record-button"
      icon={icon}
      iconPosition="start"
      onClick={onClick}
    >
      {label}
    </GlassButton>
  ) : (
    <button
      type="button"
      className="hero-record-button glass-lite inline-flex shrink-0 items-center justify-center gap-2 h-12 rounded-full px-6 text-[15px] font-semibold whitespace-nowrap"
      onFocus={keepFallback}
      onPointerDown={keepFallback}
      onClick={onClick}
    >
      {icon}
      {label}
    </button>
  );
});
