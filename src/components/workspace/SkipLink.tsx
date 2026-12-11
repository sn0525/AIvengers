export function SkipLink({
  href,
  label = '本文へスキップ',
}: {
  href: string;
  label?: string;
}) {
  return (
    <a
      href={href}
      className="fixed left-3 top-2 z-[60] -translate-y-20 rounded-button bg-blue px-3 py-2 text-[11px] font-medium text-surface shadow-pop transition-transform focus:translate-y-0"
    >
      {label}
    </a>
  );
}
