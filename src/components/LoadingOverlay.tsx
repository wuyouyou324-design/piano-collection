import { useProgress } from '@react-three/drei';

interface LoadingOverlayProps {
  visible: boolean;
  title?: string;
}

export function LoadingOverlay({
  visible,
  title = 'Concert Grand Piano',
}: LoadingOverlayProps) {
  const { progress } = useProgress();
  const clamped = Math.max(8, Math.min(100, Math.round(progress)));

  return (
    <div
      aria-live="polite"
      aria-hidden={!visible}
      className={`fixed inset-0 z-20 flex flex-col items-center justify-center bg-[#09090b] px-6 transition-opacity duration-500 ${
        visible ? 'opacity-100' : 'pointer-events-none opacity-0'
      }`}
    >
      <p className="text-xs tracking-[0.34em] text-[#c8a96a]">PIANO COLLECTION</p>
      <h2 className="mt-2.5 text-center font-[family-name:var(--font-display)] text-3xl font-normal tracking-wide text-[#f4efe6] sm:text-4xl">
        {title}
      </h2>

      <div className="mt-8 h-px w-56 overflow-hidden bg-white/10">
        <div
          className="h-full bg-[#c8a96a] transition-transform duration-300 ease-out"
          style={{
            transform: `scaleX(${clamped / 100})`,
            transformOrigin: 'left center',
          }}
        />
      </div>

      <p className="mt-3 text-xs tabular-nums tracking-[0.12em] text-[#9b958a]">
        載入 3D 鋼琴模型中 · {clamped}%
      </p>
    </div>
  );
}
