import { useMemo } from 'preact/hooks';
import { encode } from 'uqr';

export function QrCode({ value, label }: { value: string; label: string }) {
  const { width, path } = useMemo(() => {
    const { size, data } = encode(value);
    const path = data
      .flatMap((row, y) => row.map((on, x) => (on ? 'M' + x + ',' + y + 'h1v1h-1Z' : '')))
      .join('');
    return { width: size + 8, path };
  }, [value]);
  return (
    <svg
      role="img"
      aria-label={label}
      shape-rendering="crispEdges"
      viewBox={'-4 -4 ' + width + ' ' + width}
    >
      <path d={path} />
    </svg>
  );
}
