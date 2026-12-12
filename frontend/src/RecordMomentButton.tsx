import { Plus } from "@phosphor-icons/react";
import { lazy, Suspense } from "react";

const GlassButton = lazy(
  () => import("./components/liquid-glass/glass-button"),
);

export default function RecordMomentButton({
  onClick,
}: {
  onClick: () => void;
}) {
  const label = "记录此刻";
  const icon = <Plus size={18} aria-hidden />;

  return (
    <Suspense
      fallback={
        <button
          type="button"
          className="hero-record-button h-12 rounded-full px-6 text-[15px] font-semibold"
          onClick={onClick}
        >
          {icon}
          {label}
        </button>
      }
    >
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
    </Suspense>
  );
}
