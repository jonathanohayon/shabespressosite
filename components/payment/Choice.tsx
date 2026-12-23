/** One option of a group of radio buttons. */
export default function Choice({
  name,
  checked,
  onSelect,
  title,
  detail,
  price,
}: {
  name: string;
  checked: boolean;
  onSelect: () => void;
  title: string;
  detail?: string;
  price?: React.ReactNode;
}) {
  return (
    <label
      className={`flex cursor-pointer items-center gap-4 rounded-lg border p-4 ${
        checked ? "border-copper bg-paper" : "border-line hover:border-muted"
      }`}
    >
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={onSelect}
        className="h-5 w-5 shrink-0 accent-copper"
      />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        {detail && <span className="block text-sm text-muted">{detail}</span>}
      </span>
      {price && <span className="font-semibold">{price}</span>}
    </label>
  );
}
