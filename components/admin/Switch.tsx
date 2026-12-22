type Props = { label: string; checked: boolean; onChange: (checked: boolean) => void };

export default function Switch({ label, checked, onChange }: Props) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 shrink-0 accent-copper" />
      <span>{label}</span>
    </label>
  );
}
