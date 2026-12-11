import type { TaskCategory } from "@/types/competition";

/*
 * Original explanatory diagrams. Static SVG with invented positions.
 * They show what each task means in the abstract. They are not footage, annotations,
 * model output, or results, and every use is captioned as illustrative.
 */

const teal = "var(--color-teal)";
const sand = "var(--color-sand)";
const cloud = "var(--color-cloud)";

interface FishSpec { x: number; y: number; scale: number; flip?: boolean }

/** Bounding box of a Fish glyph, with padding. Head is on the left unless flipped. */
function bbox({ x, y, scale, flip }: FishSpec, pad = 7) {
  const left = flip ? -15 * scale : -9 * scale;
  const right = flip ? 9 * scale : 15 * scale;
  return { x: x + left - pad, y: y - 7 * scale - pad, w: right - left + pad * 2, h: 14 * scale + pad * 2 };
}

function Fish({ x, y, scale, flip = false, fill = cloud, opacity = 0.7 }: FishSpec & { fill?: string; opacity?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})`} fill={fill} opacity={opacity}>
      <ellipse cx="0" cy="0" rx="9" ry="5" />
      <path d="M7 0 L15 -6 L15 6 Z" />
      <circle cx="-4.5" cy="-1.2" r="1" fill="var(--color-navy)" />
    </g>
  );
}

function Backdrop() {
  return (
    <>
      <rect width="480" height="270" rx="12" fill="var(--color-navy)" />
      {[60, 120, 180, 240, 300, 360, 420].map((x) => <line key={`v${x}`} x1={x} y1="0" x2={x} y2="270" stroke={cloud} strokeOpacity="0.05" />)}
      {[54, 108, 162, 216].map((y) => <line key={`h${y}`} x1="0" y1={y} x2="480" y2={y} stroke={cloud} strokeOpacity="0.05" />)}
    </>
  );
}

function DetectionDiagram() {
  const fish: FishSpec[] = [
    { x: 100, y: 78, scale: 1.7 },
    { x: 238, y: 150, scale: 2.1, flip: true },
    { x: 360, y: 74, scale: 1.5 },
    { x: 396, y: 202, scale: 1.8, flip: true },
    { x: 130, y: 208, scale: 1.4 },
  ];
  return (
    <>
      <Backdrop />
      {fish.map((spec, index) => {
        const box = bbox(spec);
        return (
          <g key={index}>
            <Fish {...spec} />
            <rect x={box.x} y={box.y} width={box.w} height={box.h} rx="3" fill="none" stroke={teal} strokeWidth="2" strokeDasharray="6 4" />
            <rect x={box.x} y={box.y - 17} width="38" height="17" rx="3" fill={teal} />
            <text x={box.x + 19} y={box.y - 4.5} fontSize="12" fontWeight="600" textAnchor="middle" fill="var(--color-navy)">fish</text>
          </g>
        );
      })}
      <text x="16" y="258" fontSize="13" fill={cloud} opacity="0.7">One frame</text>
    </>
  );
}

function TrackingDiagram() {
  const tracks = [
    { id: 1, color: teal, path: "M62 163 C89 184 134 189 154 153 S184 92 222 113 S265 161 303 145 S338 106 394 101",
      positions: [[62, 163], [122, 179], [175, 116], [235, 122], [303, 145], [394, 101]], label: [405, 103] },
    { id: 2, color: sand, path: "M410 191 C367 223 326 207 291 183 S244 149 211 161 S178 207 136 214 S84 200 58 209",
      positions: [[410, 191], [353, 210], [291, 183], [219, 158], [159, 206], [58, 209]], label: [22, 228] },
    { id: 3, color: cloud, path: "M325 62 C302 31 254 30 238 67 S289 110 274 149 S223 175 239 215 S284 236 307 221",
      positions: [[325, 62], [265, 42], [240, 81], [278, 134], [236, 194], [307, 221]], label: [318, 222] },
  ];
  return (
    <>
      <rect width="480" height="270" rx="12" fill="var(--color-navy)" />
      <rect x="12" y="12" width="456" height="246" rx="9" fill="none" stroke={cloud} strokeOpacity="0.18" />
      <text x="27" y="37" fontSize="13" fill={cloud}>Positions across frames</text>
      {tracks.map(({ id, color, path }) =>
        <path key={id} d={path} fill="none" stroke={color} strokeWidth="2.5" strokeOpacity="0.8" />)}
      {tracks.map(({ id, color, positions, label }) => (
        <g key={id}>
          {positions.map(([x, y], step) => {
            const latest = step === positions.length - 1;
            return <circle key={step} cx={x} cy={y} r={latest ? 7 : 4.5} fill={latest ? color : "var(--color-navy)"}
              stroke={color} strokeWidth="2" opacity={0.48 + step * 0.104} />;
          })}
          <rect x={label[0]} y={label[1] - 12} width="39" height="22" rx="4" fill={color} />
          <text x={label[0] + 19.5} y={label[1] + 3} textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--color-navy)">ID {id}</text>
        </g>
      ))}
    </>
  );
}

function PredictionDiagram() {
  const observed = [[44, 206], [74, 194], [104, 178], [134, 164], [164, 152], [194, 140]];
  const future = [[222, 130], [248, 121], [274, 114], [300, 109], [326, 107], [352, 109], [378, 115], [404, 124], [430, 136], [456, 150]];
  const points = (list: number[][]) => list.map(([x, y]) => `${x},${y}`).join(" ");
  const last = observed[observed.length - 1];
  return (
    <>
      <Backdrop />
      <polyline points={points(observed)} fill="none" stroke={teal} strokeWidth="2.5" strokeLinejoin="round" />
      <polyline points={points([last, ...future])} fill="none" stroke={teal} strokeWidth="2" strokeDasharray="5 5" strokeOpacity="0.8" />
      {observed.map(([x, y]) => <circle key={x} cx={x} cy={y} r="5.5" fill={teal} />)}
      {future.map(([x, y]) => <circle key={x} cx={x} cy={y} r="5" fill="var(--color-navy)" stroke={teal} strokeWidth="2" />)}
      <text x="222" y="152" fontSize="12" textAnchor="middle" fill={cloud} opacity="0.85">t+1</text>
      <text x="456" y="176" fontSize="12" textAnchor="middle" fill={cloud} opacity="0.85">t+10</text>
      <line x1="222" y1="206" x2="456" y2="206" stroke={cloud} strokeOpacity="0.6" />
      <line x1="222" y1="200" x2="222" y2="212" stroke={cloud} strokeOpacity="0.6" />
      <line x1="456" y1="200" x2="456" y2="212" stroke={cloud} strokeOpacity="0.6" />
      <text x="339" y="228" fontSize="13" textAnchor="middle" fill={cloud} opacity="0.85">up to 10 predicted frames</text>
      <g fontSize="13" fill={cloud} opacity="0.85">
        <circle cx="28" cy="30" r="5" fill={teal} />
        <text x="42" y="35">Observed positions</text>
        <circle cx="28" cy="54" r="4.5" fill="var(--color-navy)" stroke={teal} strokeWidth="2" />
        <text x="42" y="59">Predicted positions</text>
      </g>
    </>
  );
}

const diagrams: Record<TaskCategory, () => React.JSX.Element> = {
  detection: DetectionDiagram,
  tracking: TrackingDiagram,
  prediction: PredictionDiagram,
};

export function TaskDiagram({ task, label }: { task: TaskCategory; label: string }) {
  const Diagram = diagrams[task];
  return (
    <svg viewBox="0 0 480 270" role="img" aria-label={label} className="block h-auto w-full">
      <Diagram />
    </svg>
  );
}
