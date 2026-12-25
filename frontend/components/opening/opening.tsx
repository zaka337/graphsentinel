import "./opening.css";

/**
 * Runs before the first paint. The opening plays once per visit, and never for people who asked their system for
 * less motion. Any key or click ends it at once; the key still reaches the form behind it.
 */
export const startOpening = `(function(){try{
if(sessionStorage.getItem("opening")||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
sessionStorage.setItem("opening","played")}catch(e){return}
var root=document.documentElement;root.dataset.opening="";
function end(){delete root.dataset.opening;removeEventListener("keydown",end,true);removeEventListener("pointerdown",end,true);removeEventListener("animationend",last,true)}
function last(event){if(event.animationName==="opening-leave-last")end()}
addEventListener("keydown",end,true);addEventListener("pointerdown",end,true);addEventListener("animationend",last,true);setTimeout(end,8000)})()`;

const LANES = [
  ["Ana", 60],
  ["Ben", 120],
  ["Cara", 180],
] as const;

/**
 * The project's demo case becomes its logo: two transfers go down, one returns, then the two join into the arrow
 * down and the return becomes the arrow up. Plain CSS, so it starts with the first HTML and waits for no script.
 */
export function Opening() {
  return (
    <div className="opening" aria-hidden>
      {[0, 1, 2, 3, 4].map((band) => (
        <i key={band} className="opening-band" />
      ))}
      <div className="opening-stage">
        <svg viewBox="0 0 480 240" className="opening-mark" fill="none">
          {LANES.map(([name, y]) => (
            <g key={name} className={`opening-lane opening-${name.toLowerCase()}`}>
              <text x="6" y={y + 5}>
                {name}
              </text>
              <path d={`M50 ${y}H430`} pathLength={1} />
            </g>
          ))}
          <g className="opening-move opening-first">
            <path className="opening-line" d="M120 60V121" pathLength={1} />
            <g transform="translate(120 120)">
              <path className="opening-head" d="M-30-35 0 0 30-35" />
            </g>
            <text x="136" y="95">
              9,500
            </text>
          </g>
          <g className="opening-move opening-second">
            <path className="opening-line" d="M200 120V180" pathLength={1} />
            <g transform="translate(200 180)">
              <path className="opening-head" d="M-30-35 0 0 30-35" />
            </g>
            <text x="216" y="155">
              9,400
            </text>
          </g>
          <g className="opening-move opening-return">
            <path className="opening-line" d="M280 180V60" pathLength={1} />
            <g transform="translate(280 60)">
              <path className="opening-head" d="M-30 35 0 0 30 35" />
            </g>
            <text x="298" y="95">
              9,300
            </text>
          </g>
        </svg>
        <p className="opening-name">GraphSentinel</p>
      </div>
    </div>
  );
}
