// The six navigation glyphs follow the line icons in the original reference.
const paths = {
  weather: 'M7 19a4 4 0 1 1 0-8 6 6 0 0 1 11 1 3.5 3.5 0 0 1 0 7ZM5 7l-2-2M10 5V2M4 10H2',
  Home: 'M3 10 12 3 21 10V21H15V14H9V21H3Z',
  Calendar: 'M3 6H21V21H3ZM7 3V8M17 3V8M3 11H21',
  Lists: 'M3 6L5 8 9 3M12 6H21M3 16L5 18 9 13M12 16H21',
  Meals: 'M4 3V9Q4 13 10 10V3M7 3V21M19 21V3Q14 5 15 14H19',
  Family:
    'M3 20V18Q3 13 10 13T17 18V20ZM6 7A4 4 0 1 0 14 7A4 4 0 1 0 6 7M17 5Q22 8 17 11M19 14Q22 15 22 20',
  Photos: 'M3 4H21V20H3ZM3 17L9 11 14 16 17 13 21 17M16 8A1.25 1.25 0 1 1 16 10.5A1.25 1.25 0 1 1 16 8Z',
  plus: 'M5 12H19M12 5V19',
  back: 'M15 5L8 12L15 19',
  next: 'M9 5L16 12L9 19',
  down: 'M5 9L12 16L19 9',
  close: 'M5 5L19 19M5 19L19 5',
  edit: 'M4 16 17 3Q18 2 19 3L21 5Q22 6 21 7L8 20L3 21ZM14 6L18 10',
  settings:
    'M12 8.5A3.5 3.5 0 1 0 12 15.5A3.5 3.5 0 1 0 12 8.5M10 2H14L14.8 4.5L17 5.6L19.5 5L21.5 8.5L19.7 10.4V13.6L21.5 15.5L19.5 19L17 18.4L14.8 19.5L14 22H10L9.2 19.5L7 18.4L4.5 19L2.5 15.5L4.3 13.6V10.4L2.5 8.5L4.5 5L7 5.6L9.2 4.5Z',
  expand: 'M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15',
  collapse: 'M3 9H9V3M15 3V9H21M21 15H15V21M9 21V15H3',
  check: 'M4 12L10 18L20 6',
  trash: 'M3 6H21M9 6V3H15V6M5 6L6 21H18L19 6M10 10V17M14 10V17',
  repeat: 'M7 5H18L15 2M18 5L15 8M7 5Q3 5 3 10V13M17 19H6L9 16M6 19L9 22M17 19Q21 19 21 14V11',
  book: 'M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20',
  pause: 'M8 5V19M16 5V19',
  play: 'M6 4L20 12L6 20Z',
  upload: 'M12 16V3M6 9L12 3L18 9M4 16V21H20V16',
  download: 'M12 3V16M6 10L12 16L18 10M4 16V21H20V16',
  history: 'M3 4V10H9M3 10A9 9 0 1 1 4 17M12 7V12L15 14',
  clock: 'M12 3A9 9 0 1 0 12 21A9 9 0 1 0 12 3M12 7V12L16 14',
  bowl: 'M3 11H21Q21 17 15 19H9Q3 17 3 11ZM8 21H16M8 7Q10 5 8 3M14 7Q16 5 14 3',
  basket: 'M2 9H22L19 20H5ZM6 9L10 3M18 9L14 3M9 13V16M15 13V16',
  dots: 'M5 12H5.1M12 12H12.1M19 12H19.1',
  folder: 'M3 5H10L12 8H21V20H3ZM3 10H21',
  search: 'M10 3A7 7 0 1 0 10 17A7 7 0 1 0 10 3M15 15L21 21',
  pin: 'M12 21S4 13 4 9A8 8 0 1 1 20 9Q20 13 12 21ZM12 6A3 3 0 1 0 12 12A3 3 0 1 0 12 6',
};
export type Glyph = keyof typeof paths;
export function Icon({ name }: { name: Glyph }) {
  return (
    <svg
      aria-hidden="true"
      class="icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width={name === 'dots' ? 3.5 : 1.85}
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
