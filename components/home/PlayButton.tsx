export default function PlayButton({ running, label, onClick, className = "" }: { running: boolean; label: string; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`absolute end-3 bottom-3 flex size-11 cursor-pointer items-center justify-center rounded-full bg-ink/70 text-paper hover:bg-ink ${className}`}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d={running ? "M6 5h4v14H6zM14 5h4v14h-4z" : "M8 5v14l11-7z"} />
      </svg>
    </button>
  );
}
