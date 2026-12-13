// A decorative QR-style pattern. It does not encode anything and will not scan.
// The Arena phase replaces it with a real QR code for the contest link.
const SIZE = 25;

function buildCells(seed) {
  let state = seed;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };

  const cells = [];
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const topLeft = x < 7 && y < 7;
      const topRight = x >= SIZE - 7 && y < 7;
      const bottomLeft = x < 7 && y >= SIZE - 7;
      let on;

      if (topLeft || topRight || bottomLeft) {
        const lx = topRight ? x - (SIZE - 7) : x;
        const ly = bottomLeft ? y - (SIZE - 7) : y;
        on = lx === 0 || lx === 6 || ly === 0 || ly === 6 || (lx >= 2 && lx <= 4 && ly >= 2 && ly <= 4);
      } else if (
        (x === 7 && y < 8) || (y === 7 && x < 8) ||
        (x === SIZE - 8 && y < 8) || (y === 7 && x >= SIZE - 8) ||
        (x === 7 && y >= SIZE - 8) || (y === SIZE - 8 && x < 8)
      ) {
        on = false;
      } else {
        on = random() > 0.52;
      }
      if (on) cells.push([x, y]);
    }
  }
  return cells;
}

export default function QrPattern({ seed = 4821 }) {
  const cells = buildCells(seed);
  return (
    <svg viewBox="-2 -2 29 29" shapeRendering="crispEdges" role="img" aria-label="Sample QR pattern" className="block h-auto w-full">
      <rect x="-2" y="-2" width="29" height="29" fill="#FFFFFF" />
      <g fill="#0F172A">
        {cells.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />
        ))}
      </g>
    </svg>
  );
}
