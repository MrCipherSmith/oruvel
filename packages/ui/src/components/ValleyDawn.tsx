// The backdrop of the front screens: the valley of the river at sunrise, drawn here as flat
// cut-paper shapes in the project palette (PRD 5.5). No picture file and no text; every
// colour is a theme property. The left third is kept as calm sky and low ground, because the
// game's name and the menu stand there. The drawing is still: nothing moves or flashes.

import styles from "./ValleyDawn.module.css";

interface BlockProps {
  /** Left end of the base line, base line height, width and height of the front face. */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** Plastered (pale) instead of bare mud brick. */
  readonly pale?: boolean;
  readonly door?: boolean;
}

const BATTER = 0.09;
const DEPTH = 9;

/** One clay block of the far town: a leaning front, a lit roof and a side in shade. */
function Block({ x, y, w, h, pale = false, door = false }: BlockProps) {
  const lean = h * BATTER;
  const top = y - h;
  const front = `${x},${y} ${x + w},${y} ${x + w - lean},${top} ${x + lean},${top}`;
  const roof = `${x + lean},${top} ${x + w - lean},${top} ${x + w - lean + DEPTH},${top - DEPTH * 0.55} ${x + lean + DEPTH},${top - DEPTH * 0.55}`;
  const side = `${x + w},${y} ${x + w + DEPTH},${y - DEPTH * 0.55} ${x + w - lean + DEPTH},${top - DEPTH * 0.55} ${x + w - lean},${top}`;
  return (
    <g>
      <polygon class={styles.wallShade} points={side} />
      <polygon class={pale ? styles.wallPale : styles.wall} points={front} />
      <polygon class={pale ? styles.roofPale : styles.roof} points={roof} />
      {door ? <rect class={styles.opening} x={x + w * 0.5 - 3} y={y - Math.min(13, h * 0.55)} width={6} height={Math.min(13, h * 0.55)} /> : null}
    </g>
  );
}

interface PalmProps {
  readonly x: number;
  readonly y: number;
  readonly height: number;
  /** Sideways lean of the crown, in drawing units. */
  readonly lean: number;
  readonly size: number;
}

const FROND_ANGLES: readonly number[] = [-172, -146, -118, -92, -64, -36, -8, 16, 196];

function Palm({ x, y, height, lean, size }: PalmProps) {
  const crownX = x + lean;
  const crownY = y - height;
  const trunk = `M${x - size * 0.05} ${y} Q${x + lean * 0.2} ${y - height * 0.55} ${crownX - size * 0.03} ${crownY} L${crownX + size * 0.03} ${crownY} Q${x + lean * 0.2 + size * 0.09} ${y - height * 0.55} ${x + size * 0.07} ${y}Z`;
  const frond = `M0 0 Q${size * 0.5} ${-size * 0.34} ${size} ${size * 0.08} Q${size * 0.48} ${-size * 0.1} 0 ${size * 0.06}Z`;
  return (
    <g>
      <path class={styles.trunk} d={trunk} />
      {FROND_ANGLES.map((angle, index) => (
        <path
          key={angle}
          class={index % 2 === 0 ? styles.frondDark : styles.frond}
          d={frond}
          transform={`translate(${crownX} ${crownY}) rotate(${angle})`}
        />
      ))}
    </g>
  );
}

interface ReedProps {
  readonly x: number;
  readonly y: number;
  /** Heights of the blades, left to right. */
  readonly blades: readonly number[];
  /** Darker blades, for reeds that stand against light ground. */
  readonly dark?: boolean;
}

const REED_STEP = 9;

function Reeds({ x, y, blades, dark = false }: ReedProps) {
  const middle = (blades.length - 1) / 2;
  return (
    <g>
      {blades.map((height, index) => {
        const foot = x + index * REED_STEP;
        const tip = foot + (index - middle) * 5;
        return (
          <polygon
            key={index}
            class={dark ? (index % 2 === 0 ? styles.frondDark : styles.reedDark) : index % 3 === 0 ? styles.reedDark : styles.reed}
            points={`${foot - 3.5},${y} ${foot + 3.5},${y} ${tip},${y - height}`}
          />
        );
      })}
    </g>
  );
}

interface Props {
  /** Under a sheet: the drawing is dimmed so that the sheet's plates carry the screen. */
  readonly dimmed?: boolean;
}

export function ValleyDawn({ dimmed = false }: Props) {
  return (
    <div class={styles.backdrop} data-dimmed={dimmed ? "yes" : "no"} aria-hidden="true">
      <svg class={styles.art} viewBox="0 0 1280 800" preserveAspectRatio="xMidYMax slice" focusable="false">
        {/* Sky: flat bands that warm towards the sun. */}
        <rect class={styles.skyHigh} width="1280" height="800" />
        <ellipse class={styles.skyMid} cx="900" cy="420" rx="1040" ry="318" />
        <ellipse class={styles.skyBlush} cx="900" cy="420" rx="790" ry="236" />
        <ellipse class={styles.skyWarm} cx="900" cy="420" rx="560" ry="164" />
        <ellipse class={styles.skyGlow} cx="900" cy="420" rx="350" ry="100" />

        {/* The sun, a third of it still behind the far ridge. */}
        <circle class={styles.sunHalo} cx="900" cy="384" r="98" />
        <circle class={styles.sunRing} cx="900" cy="384" r="70" />
        <circle class={styles.sun} cx="900" cy="384" r="54" />

        {/* Two birds, high up. */}
        <path class={styles.bird} d="M1010 196q11-12 22-3 11-9 22 3-11-5-22 5-11-10-22-5Z" />
        <path class={styles.bird} d="M1072 166q8-9 16-2 8-7 16 2-8-4-16 4-8-8-16-4Z" />

        {/* The far ridge with the gap the river comes through. */}
        <path
          class={styles.ridgeFar}
          d="M0 386H150l16-12h170l20 16h150l16-10h130l26 20h110l22 10h170l22 12h120l20-14h110l22-14h156V440H0Z"
        />
        {/* Table lands on both sides of the valley: a lit top and a face in shade. */}
        <path class={styles.cliff} d="M0 366H132l20 16h150l24 18h110l40 24H0Z" />
        <path class={styles.cliffShade} d="M0 388h180l18 14h130l30 22H0Z" />
        <path class={styles.cliffDeep} d="M0 406h120l20 10h110l18 8H0Z" />
        <path class={styles.cliff} d="M1280 296h-88l-20 24h-86l-22 32h-66l-24 30h-54l-30 42h390Z" />
        <path class={styles.cliffShade} d="M1280 340h-70l-18 24h-90l-20 24h-70l-28 36h296Z" />
        <path class={styles.cliffDeep} d="M1280 382h-96l-22 16h-86l-20 26h224Z" />

        {/* The valley floor: dry ground, then the green the flood leaves along the river. */}
        <path class={styles.ground} d="M0 416C300 408 640 420 880 418C1010 417 1150 412 1280 416V800H0Z" />
        <path class={styles.dune} d="M0 452C120 436 250 440 360 462C250 470 120 478 0 500Z" />
        <path class={styles.dune} d="M250 486C360 468 500 462 610 470C520 490 400 506 300 522Z" />
        <path class={styles.plain} d="M846 420C700 440 420 470 250 540C120 592 40 650 0 690V800H1280V560C1200 520 1100 470 960 420Z" />
        <path class={styles.plainLight} d="M838 424C720 440 560 462 470 492C560 500 680 478 770 458C820 446 850 436 862 426Z" />

        {/* Fields on the near bank: dark new silt, young green, ripe gold. */}
        <path class={styles.fieldSilt} d="M386 566 566 520 640 546 452 598Z" />
        <path class={styles.fieldGreen} d="M466 604 652 552 716 580 536 640Z" />
        <path class={styles.fieldGold} d="M552 648 730 588 790 622 620 690Z" />
        <path class={styles.fieldGreen} d="M300 612 372 572 438 604 360 648Z" />
        <path class={styles.fieldGold} d="M210 668 286 620 346 654 268 706Z" />
        <path class={styles.fieldGreen} d="M374 656 452 612 522 648 446 700Z" />
        <path class={styles.fieldRow} d="M410 572 586 527M434 584 612 537M496 616 678 564M520 630 700 574M584 660 756 602M604 676 776 616" />

        {/* Palms far off on the near bank. */}
        <Palm x={612} y={500} height={44} lean={-5} size={22} />
        <Palm x={640} y={506} height={34} lean={4} size={18} />
        <Palm x={690} y={486} height={30} lean={-3} size={15} />

        {/* The river: narrow at the gap, wide at the viewer's feet. */}
        <path
          class={styles.bank}
          d="M892 414C866 432 770 446 742 476C716 506 806 530 824 566C846 612 676 676 588 800H1076C1094 706 1030 618 992 566C960 522 818 506 806 478C796 454 884 434 910 414Z"
        />
        <path
          class={styles.river}
          d="M896 416C872 432 786 450 758 478C736 502 822 528 842 564C866 612 706 684 626 800H1040C1064 708 1006 622 968 568C938 526 800 506 790 478C782 456 882 434 906 416Z"
        />
        {/* The sun on the water. */}
        <g class={styles.glint}>
          <rect x="884" y="430" width="22" height="4" rx="2" />
          <rect x="886" y="582" width="34" height="6" rx="3" />
          <rect x="872" y="612" width="60" height="7" rx="3.5" />
          <rect x="856" y="700" width="96" height="9" rx="4.5" />
          <rect x="870" y="738" width="64" height="9" rx="4.5" />
          <rect x="842" y="774" width="124" height="10" rx="5" />
        </g>

        {/* A reed boat with a linen sail. */}
        <path class={styles.hull} d="M858 664h82l-13 13h-56Z" />
        <path class={styles.mast} d="M896 618h4v48h-4Z" />
        <path class={styles.sail} d="M902 622 928 660H902Z" />

        {/* The town on the far bank. */}
        <Block x={960} y={478} w={40} h={26} door />
        <Block x={1008} y={480} w={34} h={42} pale door />
        <Block x={1052} y={478} w={48} h={28} />
        <path class={styles.mast} d="M1071 404h3v48h-3Z" />
        <path class={styles.pennant} d="M1074 404h22l-7 6 7 6h-22Z" />
        <Block x={978} y={502} w={36} h={24} pale />
        <Block x={1024} y={510} w={44} h={32} door />
        <Block x={1080} y={506} w={36} h={44} door />
        <Block x={1126} y={500} w={42} h={26} pale door />
        <Block x={1054} y={534} w={38} h={24} pale door />

        {/* Near ground on the right, palms and reeds. */}
        <path class={styles.nearBank} d="M1280 606C1190 610 1100 650 1064 800H1280Z" />
        <Palm x={1218} y={720} height={196} lean={-22} size={88} />
        <Palm x={1262} y={748} height={140} lean={14} size={70} />
        <Palm x={1164} y={752} height={112} lean={-8} size={58} />
        <Reeds x={1082} y={800} blades={[50, 84, 66, 104, 78, 56]} />

        {/* Near ground on the left, behind the menu. */}
        <path class={styles.nearBank} d="M0 664C150 640 330 690 470 800H0Z" />
        <Reeds x={548} y={800} blades={[34, 58, 44, 70, 50]} dark />
      </svg>
    </div>
  );
}
