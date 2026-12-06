export function BrandLogo({
  collapsed = false,
  light = false,
}: {
  collapsed?: boolean;
  light?: boolean;
}) {
  return (
    <div className="flex items-center gap-2.5 shrink-0">
      <svg
        width="32"
        height="32"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-hidden="true"
      >
        <rect width="32" height="32" rx="8" fill={light ? '#2563EB' : '#14213D'} />
        <path
          d="M9 11.5L16 7.5L23 11.5V20.5L16 24.5L9 20.5V11.5Z"
          stroke="#FFFFFF"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M9 11.5L16 15.5L23 11.5"
          stroke="#FFFFFF"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path d="M16 15.5V24.5" stroke="#93C5FD" strokeWidth="1.75" strokeLinecap="round" />
      </svg>
      {!collapsed && (
        <span
          className={`font-display text-lg font-bold tracking-tight whitespace-nowrap ${
            light ? 'text-white' : 'text-[#14213D]'
          }`}
        >
          STOCKIFY
        </span>
      )}
    </div>
  );
}
