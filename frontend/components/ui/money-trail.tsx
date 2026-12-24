import { formatGap, formatMoney } from "@/lib/format";
import { type Move, trailOf } from "@/lib/trail";
import { cn } from "@/lib/utils";

const NAMES = 116;
const TOP = 20;
const LANE = 46;
/** How far an arc over several lines reaches to the right. */
const BEND = 26;

/**
 * Money over time. Every party has a line, every transfer goes from line to line, and time runs to the right.
 * A chain becomes a staircase, a ring climbs back to its first line. The list next to it holds the same facts as text.
 */
export function MoneyTrail({ moves, className }: { moves: Move[]; className?: string }) {
  const trail = trailOf(moves);
  if (!trail) return null;
  const { lanes, steps } = trail;
  const last = steps[steps.length - 1];
  const width = NAMES + trail.width + (Math.abs(last.to - last.from) > 1 ? BEND : 0);
  const floor = TOP + (lanes.length - 1) * LANE;
  const height = floor + 44;
  const y = (lane: number) => TOP + lane * LANE;
  const most = Math.max(...steps.map((step) => step.move.amount));
  const returned = last.returns;
  const text =
    `${steps.length} transfers between ${lanes.join(", ")}.` + (returned ? ` The money returns to ${lanes[steps[0].from]}.` : "");

  return (
    <div className={cn("overflow-x-auto", className)} tabIndex={0} role="group" aria-label="Money trail, scrollable">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ minWidth: Math.min(width, 520), maxWidth: width * 1.25 }}
        className="block w-full"
        role="img"
        aria-label={text}
      >
        {lanes.map((name, index) => (
          <g key={name}>
            <line x1={NAMES - 8} x2={width} y1={y(index)} y2={y(index)} stroke="var(--line-strong)" strokeWidth={index === steps[0].from ? 1.75 : 1} />
            <text x={0} y={y(index) + 4.5} fontSize={13} fontFamily="var(--font-mono)" fontWeight={index === steps[0].from ? 650 : 400} fill="var(--ink)">
              {name.length > 14 ? `${name.slice(0, 13)}…` : name}
            </text>
          </g>
        ))}
        {steps.map(({ move, from, to, x, returns }, index) => {
          const color = returns ? "var(--critical)" : "var(--accent)";
          const at = NAMES + x;
          const down = to > from ? 1 : -1;
          const start = y(from);
          const end = y(to);
          // A long way is drawn as an arc, so that it does not hide the lines it crosses.
          const bend = Math.abs(to - from) > 1 ? BEND : 0;
          const middle = (start + end) / 2;
          // The direction in which the line arrives, in degrees.
          const turn = (Math.atan2(end - middle, -bend * 2) * 180) / Math.PI;
          return (
            <g key={move.transactionId}>
              {index > 0 && (
                <text x={(at + NAMES + steps[index - 1].x) / 2} y={floor + 34} fontSize={11.5} textAnchor="middle" fill="var(--faint)">
                  {formatGap(steps[index - 1].move.timestamp, move.timestamp)}
                </text>
              )}
              <line x1={at} x2={at} y1={floor + 16} y2={floor + 22} stroke="var(--line-strong)" />
              {from === to ? (
                <circle cx={at} cy={start} r={6} fill="none" stroke={color} strokeWidth={2} />
              ) : (
                <>
                  <path
                    d={`M${at} ${start}Q${at + bend * 2} ${middle} ${at + bend / 3} ${end - down * 7}`}
                    fill="none"
                    stroke={color}
                    strokeWidth={1.75 + 2 * (move.amount / most)}
                  />
                  <path d="M0 0-11-5.5v11z" transform={`translate(${at} ${end}) rotate(${turn})`} fill={color} />
                  <circle cx={at} cy={start} r={3.5} fill={color} />
                </>
              )}
              <text
                x={at + 9 + bend}
                y={middle + 4}
                fontSize={12.5}
                fontFamily="var(--font-mono)"
                fontWeight={returns ? 650 : 500}
                fill={returns ? "var(--critical)" : "var(--ink)"}
                stroke="var(--panel)"
                strokeWidth={4}
                paintOrder="stroke"
              >
                {formatMoney(move.amount, move.currency)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
