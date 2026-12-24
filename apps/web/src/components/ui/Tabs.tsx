"use client";

interface TabsProps<T extends string> {
  label: string;
  tabs: Array<{ id: T; name: string; count?: number }>;
  active: T;
  onChange: (id: T) => void;
}

export function Tabs<T extends string>({ label, tabs, active, onChange }: TabsProps<T>) {
  return (
    <div role="group" aria-label={label} className="-mx-4 flex overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          aria-pressed={active === tab.id}
          onClick={() => onChange(tab.id)}
          className={`-mb-px whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm font-semibold ${
            active === tab.id ? 'border-accent text-ink' : 'border-transparent text-ink-2 hover:text-ink'
          }`}
        >
          {tab.name}
          {tab.count !== undefined && <span className="ms-1.5 font-normal text-ink-3">{tab.count}</span>}
        </button>
      ))}
    </div>
  );
}
