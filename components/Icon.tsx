const paths = {
  reset: "M2.5 6a3.5 3.5 0 1 0 1-2.5M2.5 1.5v2.5H5",
  upload: "M6 8.5V2M3 4.5l3-3 3 3M2 10.5h8",
  close: "M3 3l6 6M9 3 3 9",
  download: "M6 1.5v6.5M3 5.5l3 3 3-3M2 10.5h8",
  chevron: "M3 4.5l3 3 3-3",
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg className={`icon icon-${name}`} viewBox="0 0 12 12" aria-hidden="true">
      <path d={paths[name]} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
