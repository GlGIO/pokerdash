// Troféu em pixel art (grade 12 × 12), no traço do resto da pele Balatro.
// `empty` = silhueta tracejada, para troféus ainda em disputa.

// X = corpo dourado · h = brilho · o = sombra
const ROWS = [
  "..XXXXXXXX..",
  "XXXhXXXXXoXX",
  "X.XhXXXXXo.X",
  "X.XhXXXXXo.X",
  ".XXhXXXXXoX.",
  "..XXXXXXXo..",
  "...XXXXXo...",
  ".....Xo.....",
  ".....Xo.....",
  "...XXXXXX...",
  "..XXXXXXXXo.",
  "..oooooooo..",
];

const FILL: Record<string, string> = {
  X: "var(--gold)",
  h: "#fff3c4",
  o: "var(--gold-deep)",
};

export function Trophy({ empty = false, size = 64 }: { empty?: boolean; size?: number }) {
  const cells: { x: number; y: number; c: string }[] = [];
  ROWS.forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (c !== ".") cells.push({ x, y, c });
    }),
  );

  return (
    <svg
      className={`trophy${empty ? " trophy--empty" : ""}`}
      width={size}
      height={size}
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      aria-hidden
    >
      {cells.map(({ x, y, c }) => (
        <rect
          key={`${x}-${y}`}
          x={x}
          y={y}
          width={1}
          height={1}
          fill={empty ? "currentColor" : FILL[c]}
          opacity={empty ? 0.28 : 1}
        />
      ))}
    </svg>
  );
}
