interface FiguresProps {
  items: Array<{ name: string; value: string | number | null | undefined; note?: string }>;
}

/** Key numbers in one row. A figure that cannot be worked out yet says so instead of showing zero. */
export function Figures({ items }: FiguresProps) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-6 lg:grid-cols-4">
      {items.map((item) => (
        <div key={item.name} className="flex flex-col border-t border-line-strong pt-3">
          <dt className="text-sm text-ink-2">{item.name}</dt>
          <dd className={item.value == null ? 'text-ink-3' : 'text-2xl font-bold tabular-nums'}>{item.value ?? 'No data yet'}</dd>
          {item.note && <dd className="text-sm text-ink-3">{item.note}</dd>}
        </div>
      ))}
    </dl>
  );
}
