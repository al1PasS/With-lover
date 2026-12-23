import { useId } from "react";
import {
  HandFist,
  HandPalm,
  HandPeace,
  Heart,
  Moon,
  MusicNote,
  MusicNotes,
  Sparkle,
  Star,
  Spade,
} from "@phosphor-icons/react";

// The game covers share the same little cast and paper-cut scenery.
function Palette({ id }: { id: string }) {
  return (
    <defs>
      {[
        ["cream", "#fffdf6", "#fff5e7", "#f2c9b8"],
        ["caramel", "#ffdcac", "#eeb47c", "#c37850"],
        ["berry", "#ff9b9c", "#ee667b", "#b73157"],
        ["gold", "#fff4a3", "#ffd573", "#ed9650"],
      ].map(([name, light, mid, dark]) => (
        <radialGradient id={id + name} key={name} cx=".4" cy=".25" r=".79">
          <stop stopColor={light} />
          <stop offset=".7" stopColor={mid} />
          <stop offset="1" stopColor={dark} />
        </radialGradient>
      ))}
      <linearGradient id={id + "paper"} x2=".25" y2="1">
        <stop stopColor="#ffefe0" />
        <stop offset="1" stopColor="#ffb8ab" />
      </linearGradient>
    </defs>
  );
}

function Dots({ points }: { points: number[][] }) {
  return (
    <g fill="#fff9db">
      {points.map(([x, y, r], i) =>
        i % 2 ? (
          <circle key={i} cx={x} cy={y} r={r} />
        ) : (
          <Sparkle
            key={i}
            x={x - r}
            y={y - r}
            size={r * 2}
            weight="fill"
            color={i % 4 ? "#fffbe5" : "#ffce70"}
          />
        ),
      )}
    </g>
  );
}

function Head({ id, bunny = false }: { id: string; bunny?: boolean }) {
  const fur = "url(#" + id + (bunny ? "cream" : "caramel") + ")";
  return (
    <g
      stroke={bunny ? "#d8a395" : "#b97351"}
      strokeWidth="2.2"
      strokeLinejoin="round"
    >
      {[-1, 1].map((side) => (
        <g key={side} transform={`scale(${side} 1)`}>
          {bunny ? (
            <g transform="rotate(13 34 -52)">
              <ellipse cx="34" cy="-82" rx="20" ry="52" fill={fur} />
              <ellipse
                cx="34"
                cy="-84"
                rx="10"
                ry="36"
                stroke="none"
                fill="#ffb2b3"
              />
            </g>
          ) : (
            <>
              <circle cx="57" cy="-46" r="28" fill={fur} />
              <circle cx="56" cy="-44" r="16" fill="#c98161" stroke="none" />
            </>
          )}
        </g>
      ))}
      <path
        d="M-78 6C-78-40-44-66 0-66S78-40 78 6C78 44 44 60 0 60S-78 44-78 6Z"
        fill={fur}
      />
      <g stroke="none">
        {!bunny && <ellipse cy="19" rx="28" ry="20" fill="#ffe5bc" />}
        {[-1, 1].map((side) => (
          <g key={side} transform={`scale(${side} 1)`}>
            <ellipse
              cx="50"
              cy="20"
              rx="13"
              ry="8"
              fill={bunny ? "#ffacb1" : "#f4927c"}
            />
            <ellipse cx="32" cy="3" rx="5.8" ry="7.8" fill="#522f34" />
            <circle cx="30.5" cy=".5" r="1.9" fill="white" />
            <path
              d="M46 18l-2 4m9-4l-2 4"
              stroke="#fff6e8"
              strokeLinecap="round"
              opacity=".7"
            />
          </g>
        ))}
        <ellipse
          cy="11"
          rx={bunny ? 4 : 8}
          ry={bunny ? 3 : 5.5}
          fill={bunny ? "#c95f65" : "#653b34"}
        />
        <path
          d="M0 14v4m-10 0q5 9 10 0 5 9 10 0"
          stroke="#673b36"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
        />
      </g>
      {bunny && (
        <g
          transform="translate(-47 -54) rotate(-23)"
          fill={`url(#${id}berry)`}
          stroke="#cc596e"
        >
          <path d="M0 1Q-27-26-27-4T0 2Q27 22 27-1T0 1" />
          <circle r="8" />
        </g>
      )}
    </g>
  );
}

function Letter({ id }: { id: string }) {
  return (
    <g stroke="#d99080" strokeWidth="2" strokeLinejoin="round">
      <rect
        x="-91"
        y="-54"
        width="182"
        height="108"
        rx="11"
        fill={`url(#${id}paper)`}
      />
      <path d="M-88 50L-5-9Q0-13 5-9L88 50" fill="#ffdcc8" />
      <path
        d="M-89-49Q-86-54-80-54H80Q86-54 89-49L7 14Q0 20-7 14Z"
        fill="#fff2da"
      />
      <path d="M-79-44L0 15 79-44" strokeDasharray="5 5" fill="none" />
      <circle cy="6" r="24" fill={`url(#${id}berry)`} stroke="#c84058" />
      <circle cy="6" r="19" fill="none" stroke="#fff1d3" opacity=".45" />
      <Heart
        x="-14"
        y="-7"
        weight="fill"
        size="28"
        color="#fff5dc"
        stroke="none"
      />
    </g>
  );
}

function Clouds() {
  return (
    <path d="M-22 230Q-2 182 56 192Q65 125 132 143C151 78 220 115 228 155C246 116 330 118 343 159Q380 144 395 166C420 89 510 112 520 157Q540 123 582 147C594 77 695 67 707 144Q739 108 779 160V335H-22Z" />
  );
}

export function MailScene() {
  return (
    <svg className="arc-art" aria-hidden="true" viewBox="0 0 710 310">
      <Palette id="mail" />
      <g fill="#fff9e9" opacity=".62">
        <Clouds />
      </g>
      <circle
        cx="383"
        cy="170"
        r="154"
        fill="none"
        stroke="#fffdeb"
        strokeWidth="2"
        strokeDasharray="3 7"
      />
      <path d="M-50 282Q155 176 303 245T757 207V318H-50Z" fill="#ffc2b8" />
      <path
        d="M-12 311Q129 225 283 273T554 244T766 214V320H-12Z"
        fill="#f4a3a2"
      />
      <path
        d="M30 94C71 56 140 82 121 118S62 82 174 50M546 128Q655 132 627 66T721 34"
        fill="none"
        stroke="#ce637a"
        strokeWidth="2"
        strokeDasharray="5 7"
        opacity=".61"
        strokeLinecap="round"
      />
      <g transform="translate(157 41) rotate(-18) scale(.37)">
        <Letter id="mail" />
      </g>
      <g transform="translate(634 70) rotate(20) scale(.33)">
        <Letter id="mail" />
      </g>
      <Dots
        points={[
          [135, 166, 13],
          [166, 120, 4],
          [240, 82, 9],
          [59, 156, 4],
          [553, 45, 13],
          [332, 36, 4],
          [474, 35, 9],
          [516, 65, 3],
          [608, 157, 16],
          [352, 83, 3],
          [690, 98, 11],
          [583, 180, 4],
        ]}
      />
      <ellipse cx="382" cy="292" rx="216" ry="19" fill="#c46373" opacity=".3" />
      <g transform="translate(276 169) rotate(-9)">
        <ellipse
          cy="89"
          rx="62"
          ry="54"
          fill="url(#mailcream)"
          stroke="#d8a395"
          strokeWidth="2"
        />
        <Head id="mail" bunny />
      </g>
      <g transform="translate(482 165) rotate(9) scale(1.06)">
        <ellipse
          cy="83"
          rx="69"
          ry="58"
          fill="url(#mailcaramel)"
          stroke="#b97351"
          strokeWidth="2"
        />
        <path
          d="M10 61l43 50 21-18-38-45"
          fill="#8ba5b6"
          stroke="#53798e"
          strokeWidth="2"
        />
        <rect
          y="32"
          x="-61"
          width="122"
          height="40"
          rx="20"
          fill="#8fb5c4"
          stroke="#53798e"
          strokeWidth="2"
        />
        <Head id="mail" />
      </g>
      <g transform="translate(380 251) rotate(-3) scale(.99)">
        <Letter id="mail" />
      </g>
      <ellipse
        cx="291"
        cy="252"
        rx="23"
        ry="26"
        fill="url(#mailcream)"
        stroke="#d8a395"
        strokeWidth="2"
      />
      <ellipse
        cx="470"
        cy="248"
        rx="23"
        ry="26"
        fill="url(#mailcaramel)"
        stroke="#b97351"
        strokeWidth="2"
      />
      <g transform="translate(364 55) rotate(11)">
        <Heart size="52" color="url(#mailberry)" weight="fill" />
      </g>
      {[
        [173, 300, 1],
        [607, 318, 1.3],
        [83, 330, 0.65],
        [678, 322, 0.8],
      ].map(([x, y, s]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
          <path
            d="M0 0Q-9-61-44-53T0 0Q-25-87 6-86T0 0Q32-74 53-50T0 0"
            fill="#87ac92"
          />
          {[0, 72, 144, 216, 288].map((a) => (
            <ellipse
              key={a}
              cy="-45"
              rx="10"
              ry="13"
              transform={`rotate(${a} 0 -33)`}
              fill="#fff7dd"
            />
          ))}
          <circle cy="-33" r="8" fill="#ffc759" />
        </g>
      ))}
      <path
        d="M0 306Q80 258 155 295Q176 272 233 310H485Q561 268 599 292Q657 249 711 289V312H0Z"
        fill="#ffe1c4"
      />
    </svg>
  );
}

function Backdrop({ sun }: { sun?: boolean }) {
  return (
    <>
      <g
        fill={sun ? "#fff6d4" : "#e3def9"}
        transform="translate(-50 21) scale(.7 .61)"
      >
        <Clouds />
      </g>
      <g
        fill={sun ? "#ffdfa9" : "#cdc3eb"}
        transform="translate(-35 68) scale(.7 .55)"
      >
        <Clouds />
      </g>
      <Dots
        points={[
          [66, 53, 12],
          [22, 92, 3],
          [175, 22, 7],
          [240, 38, 3],
          [332, 53, 11],
          [370, 104, 4],
          [56, 123, 12],
          [128, 22, 4],
          [343, 128, 11],
          [304, 24, 3],
        ]}
      />
    </>
  );
}

export function StarsScene() {
  return (
    <svg className="arc-art" aria-hidden="true" viewBox="0 0 400 188">
      <Backdrop />
      <ellipse cx="200" cy="167" rx="122" ry="9" fill="#7868ac" opacity=".2" />
      {[Moon, Star, Star].map((Icon, i) => (
        <g
          key={i}
          transform={
            [
              "translate(133 101) rotate(-19)",
              "translate(267 101) rotate(19)",
              "translate(200 92) rotate(-3)",
            ][i]
          }
        >
          <rect
            x="-45"
            y="-56"
            width="90"
            height="120"
            rx="14"
            fill="#8275af"
            stroke="#7967a5"
            strokeWidth="2"
          />
          <rect
            x="-45"
            y="-60"
            width="90"
            height="118"
            rx="14"
            fill={i ? "#fff4dc" : "#b1a4df"}
            stroke={i ? "#c98683" : "#7667a2"}
            strokeWidth="2"
          />
          <rect
            x="-38"
            y="-53"
            width="76"
            height="104"
            rx="10"
            stroke={i ? "#e89988" : "#f7f3ff"}
            strokeWidth="1.6"
            strokeDasharray="4 3"
            fill="none"
          />
          <Icon
            weight="fill"
            size="64"
            x="-32"
            y="-31"
            color={i ? "#ffca5c" : "#fff5db"}
            stroke={i ? "#ed975a" : "#fff"}
            strokeWidth="8"
          />
          {i > 0 && (
            <g fill="#8c514a">
              <circle cx="-8" cy="3" r="2" />
              <circle cx="8" cy="3" r="2" />
              <path
                d="M-3 6Q0 11 3 6"
                stroke="#8c514a"
                fill="none"
                strokeWidth="2"
              />
            </g>
          )}
        </g>
      ))}
    </svg>
  );
}

export function BearScene() {
  return (
    <svg className="arc-art" aria-hidden="true" viewBox="0 0 400 188">
      <Palette id="duel" />
      <Backdrop sun />
      <g transform="translate(200 86) scale(.99)">
        <Head id="duel" />
      </g>
      {[HandFist, HandPalm, HandPeace].map((Icon, i) => (
        <g
          key={i}
          transform={`translate(${125 + i * 75} ${i === 1 ? 164 : 173}) rotate(${(i - 1) * 15})`}
        >
          <rect
            x="-38"
            y="-46"
            width="76"
            height="95"
            rx="12"
            fill={["#ffacac", "#95c8c1", "#bcaede"][i]}
            stroke="#fff9e7"
            strokeWidth="5"
          />
          <Icon x="-22" y="-33" weight="fill" size="44" color="#fff9e7" />
        </g>
      ))}
      <ellipse
        cx="94"
        cy="171"
        rx="20"
        ry="23"
        fill="url(#duelcaramel)"
        stroke="#b97351"
        strokeWidth="2"
      />
      <ellipse
        cx="306"
        cy="171"
        rx="20"
        ry="23"
        fill="url(#duelcaramel)"
        stroke="#b97351"
        strokeWidth="2"
      />
    </svg>
  );
}

export function PaintScene() {
  return (
    <svg className="arc-art" aria-hidden="true" viewBox="0 0 400 188">
      <g fill="#eff9e9" transform="translate(-60 25) scale(.71 .65)">
        <Clouds />
      </g>
      <path d="M0 161Q65 119 132 159T269 145 400 154V190H0Z" fill="#b0dbc5" />
      <Dots
        points={[
          [64, 72, 12],
          [113, 22, 4],
          [297, 32, 9],
          [350, 73, 4],
          [350, 130, 13],
          [80, 125, 4],
          [142, 137, 10],
        ]}
      />
      <ellipse cx="197" cy="171" rx="115" ry="9" fill="#529579" opacity=".3" />
      <g
        transform="translate(189 102) rotate(-8)"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <rect
          x="-86"
          y="-68"
          width="173"
          height="142"
          rx="11"
          fill="#439b88"
          stroke="#468979"
          strokeWidth="2"
        />
        <rect
          x="-86"
          y="-72"
          width="173"
          height="137"
          rx="11"
          fill="#fffaec"
          stroke="#488c7f"
          strokeWidth="2"
        />
        {[-60, -40, -20, 0, 20, 40, 60].map((x) => (
          <g key={x}>
            <circle cx={x} cy="-58" r="5" fill="#c4a785" />
            <rect
              x={x - 3}
              y="-81"
              width="6"
              height="24"
              rx="3"
              fill="#ffdb81"
              stroke="#ca8a46"
              strokeWidth="1.5"
            />
          </g>
        ))}
        <g fill="none" stroke="#935a4e" strokeWidth="3.5">
          <path d="M26-13C69-32 58 25 23 20M-6-26Q-14-31-7-41M9-24Q0-31 9-39" />
          <path
            d="M-41-18Q-4-12 30-18L25 24Q20 39-8 38T-39 23Z"
            fill="#ffa5a2"
          />
          <path d="M-53 38Q-8 50 47 37" />
        </g>
        <Heart weight="fill" color="#fff6d6" x="-22" y="-7" size="30" />
        <path
          d="M-58-26l6-2m-12 21 7-3m105-26 7-8"
          stroke="#fbaf62"
          strokeWidth="4"
        />
      </g>
      <g
        transform="translate(277 102) rotate(32)"
        stroke="#b17248"
        strokeWidth="2"
        strokeLinejoin="round"
      >
        <rect x="-13" y="-82" width="26" height="130" rx="7" fill="#ff9e98" />
        <rect x="-13" y="-62" width="26" height="112" fill="#ffc75a" />
        <path d="M-6-55V46" stroke="#fff0a7" strokeWidth="5" />
        <rect x="-14" y="-65" width="28" height="11" rx="3" fill="#dbe7ea" />
        <path d="M-13 49L0 78 13 49Z" fill="#ffeac9" />
        <path d="M-4 68L0 78 4 68Z" fill="#654944" stroke="#654944" />
      </g>
    </svg>
  );
}

export function SongScene() {
  const id = useId();
  return (
    <svg className="arc-art" aria-hidden="true" viewBox="0 0 400 188">
      <g fill="#ffe1d9" transform="translate(-40 31) scale(.7 .65)">
        <Clouds />
      </g>
      <path d="M0 149Q65 110 117 164T267 155 400 148V192H0Z" fill="#f4b7bb" />
      <Dots
        points={[
          [88, 35, 10],
          [129, 90, 5],
          [300, 71, 10],
          [359, 75, 3],
          [43, 140, 12],
          [270, 40, 3],
          [332, 157, 10],
        ]}
      />
      <MusicNotes
        x="68"
        y="63"
        size="47"
        color="#9c4980"
        weight="fill"
        transform="rotate(-18 90 84)"
      />
      <MusicNote
        x="279"
        y="99"
        size="42"
        color="#ac5577"
        weight="fill"
        transform="rotate(13 300 117)"
      />
      <MusicNote
        x="299"
        y="19"
        size="34"
        color="#fff7d4"
        weight="fill"
        transform="rotate(-10 316 35)"
      />
      <g transform="translate(200 120) rotate(-6) scale(.84)">
        <Palette id={id} />
        <ellipse cy="90" rx="68" ry="55" fill={`url(#${id}cream)`} />
        <Head id={id} bunny />
        <path
          d="M-89 5C-90-85 90-85 89 5"
          stroke="#865180"
          strokeWidth="20"
          fill="none"
        />
        <path
          d="M-89 0C-90-91 90-91 89 0"
          stroke="#c89edd"
          strokeWidth="13"
          fill="none"
        />
        {[-1, 1].map((dir) => (
          <g key={dir} transform={`scale(${dir} 1) rotate(-9 84 7)`}>
            <rect
              x="68"
              y="-20"
              rx="15"
              width="32"
              height="63"
              fill="#9265a0"
              stroke="#70476e"
              strokeWidth="2"
            />
            <rect
              x="80"
              y="-17"
              rx="14"
              width="29"
              height="55"
              fill="#d7b3eb"
              stroke="#70476e"
              strokeWidth="2"
            />
            <Heart x="84" y="1" size="22" weight="fill" color="#fff2c7" />
          </g>
        ))}
        <ellipse
          cx="-35"
          cy="78"
          rx="18"
          ry="25"
          fill="#fff3e4"
          stroke="#d8a395"
          strokeWidth="2"
        />
        <g transform="translate(-36 47) rotate(-16)">
          <rect
            x="-12"
            y="0"
            width="24"
            height="60"
            rx="10"
            fill="#ffbc61"
            stroke="#b96f4c"
            strokeWidth="2"
          />
          <circle r="25" fill="#e96280" stroke="#ad4662" strokeWidth="3" />
          <path
            d="M-24 1H24M-22-9H22M-22 11H22M-10-22V22M0-23V23M10-22V22"
            stroke="#ffabaf"
            strokeWidth="3"
          />
        </g>
      </g>
    </svg>
  );
}

export function CardScene({ blackjack = false }: { blackjack?: boolean }) {
  const id = useId();
  return (
    <svg className="arc-art" aria-hidden="true" viewBox="0 0 400 188">
      <Palette id={id} />
      <g
        fill="#fff7e5"
        opacity=".43"
        transform="translate(-56 39) scale(.74 .63)"
      >
        <Clouds />
      </g>
      <Dots
        points={[
          [46, 74, 10],
          [82, 32, 4],
          [293, 26, 7],
          [346, 110, 14],
          [242, 17, 4],
          [69, 150, 6],
        ]}
      />
      <ellipse
        cx="208"
        cy="169"
        rx="137"
        ry="12"
        fill="#723957"
        opacity=".14"
      />
      <g
        transform={
          blackjack
            ? "translate(141 97) rotate(-10) scale(.83)"
            : "translate(263 112) rotate(12) scale(.74)"
        }
      >
        <Head id={id} bunny={!blackjack} />
      </g>
      {(blackjack ? ["A", "K"] : ["3", "9"]).map((rank, i) => {
        const Icon = i ? Heart : Spade;
        const color = i ? "#cf4863" : "#49445e";
        return (
          <g
            key={rank}
            transform={`translate(${(blackjack ? 208 : 116) + i * 62} ${103 + i * 4}) rotate(${i ? 13 : -12})`}
          >
            <rect
              x="-43"
              y="-61"
              width="86"
              height="121"
              rx="10"
              fill="#c7897a"
            />
            <rect
              x="-43"
              y="-64"
              width="86"
              height="120"
              rx="10"
              fill="#fff9e8"
              stroke="#da9580"
              strokeWidth="2"
            />
            {[0, 180].map((angle) => (
              <text
                key={angle}
                transform={`rotate(${angle} 0 -4)`}
                x="-34"
                y="-36"
                fontSize="26"
                fontWeight="bold"
                fill={color}
              >
                {rank}
              </text>
            ))}
            <Icon weight="fill" x="-24" y="-28" size="48" color={color} />
          </g>
        );
      })}
    </svg>
  );
}

export function SnakeScene() {
  const id = useId();
  return (
    <svg className="arc-art" aria-hidden="true" viewBox="0 0 400 188">
      <Palette id={id} />
      <g fill="#f3f5ce" transform="translate(-60 16) scale(.73 .69)">
        <Clouds />
      </g>
      <path fill="#acd594" d="M0 154Q90 112 196 146T400 141V188H0Z" />
      <ellipse
        cx="180"
        cy="161"
        rx="128"
        ry="11"
        fill="#549064"
        opacity=".37"
      />
      <path
        d="M65 112Q91 161 126 132T181 135T229 97"
        stroke="#4e9876"
        strokeWidth="46"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M65 109Q91 158 126 129T181 132T229 94"
        stroke="#92cb7c"
        strokeWidth="38"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M65 103Q91 152 126 123T181 126"
        stroke="#e2efac"
        strokeDasharray="2 21"
        strokeWidth="10"
        strokeLinecap="round"
        fill="none"
      />
      <g transform="translate(222 74) rotate(-10)">
        <ellipse
          rx="55"
          ry="45"
          fill="#a0d988"
          stroke="#549567"
          strokeWidth="3"
        />
        <ellipse cx="8" cy="22" rx="41" ry="18" fill="#edf1b1" />
        {[0, 1].map((i) => (
          <g key={i} transform={`translate(${i * 42 - 11} -5)`}>
            <ellipse rx="6" ry="8" fill="#46373d" />
            <circle r="2" fill="white" cy="-3" />
            <ellipse cy="14" rx="8" ry="4" fill="#f49e91" />
          </g>
        ))}
        <path
          d="M2 14Q11 24 19 14"
          fill="none"
          stroke="#46373d"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </g>
      <g transform="translate(325 86) rotate(19)">
        <path
          d="M0 -18C40 -30 23 13 5 26Q0 30 -5 26C-26 10-36-27 0-18"
          fill={`url(#${id}berry)`}
          stroke="#b64354"
          strokeWidth="2"
        />
        <path
          d="M-20-22L-5-21L0-32L6-21L19-23L9-13L1-17L-10-12Z"
          fill="#458462"
        />
        <path
          d="M-12-6v3m12-4v3m11-2v3m-17 8v3m12-3v3m-6 6v3"
          stroke="#fff1ba"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </g>
      <Dots
        points={[
          [49, 56, 10],
          [96, 20, 4],
          [144, 62, 8],
          [299, 20, 5],
          [363, 42, 10],
          [312, 140, 10],
          [27, 140, 4],
        ]}
      />
    </svg>
  );
}

export function SpaceScene() {
  const id = useId();
  return (
    <svg className="arc-art" aria-hidden="true" viewBox="0 0 400 188">
      <Palette id={id} />
      <Dots
        points={[
          [25, 84, 4],
          [65, 140, 10],
          [114, 28, 7],
          [128, 106, 4],
          [181, 33, 11],
          [304, 96, 9],
          [364, 49, 3],
          [264, 158, 7],
          [311, 148, 3],
          [378, 116, 12],
          [279, 26, 4],
          [32, 25, 8],
        ]}
      />
      <g transform="translate(81 72) rotate(-21)">
        <circle r="30" fill={`url(#${id}gold)`} />
        <ellipse rx="48" ry="9" stroke="#f4a886" fill="none" strokeWidth="6" />
        <path d="M-26 0A26 26 0 0 1 26 0" fill="#ffda86" />
      </g>
      <path d="M181 188Q275 131 400 153V188Z" fill="#b8a8dd" />
      <g transform="translate(206 89) rotate(39)">
        <path d="M-17 52Q-21 84 0 105Q23 72 17 53" fill={`url(#${id}gold)`} />
        <path
          d="M0-6Q-64-16-60 71L0 41L60 71Q64-16 0-6"
          fill={`url(#${id}berry)`}
          stroke="#bb4262"
          strokeWidth="2"
        />
        <path
          d="M-27 54Q-58-22 0-85Q58-22 27 54Z"
          fill={`url(#${id}cream)`}
          stroke="#e39191"
          strokeWidth="2"
        />
        <path d="M-25-44Q-18-67 0-85Q18-67 25-44Z" fill={`url(#${id}berry)`} />
        <rect x="-27" y="46" width="54" height="12" rx="5" fill="#e45872" />
        <circle r="27" fill="#665794" stroke="#fab069" strokeWidth="5" />
        <g transform="translate(0 2) scale(.26)">
          <Head id={id} />
        </g>
      </g>
      <Star weight="fill" x="307" y="33" size="36" color="#ffdf84" />
    </svg>
  );
}
