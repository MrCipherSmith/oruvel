// The signs over buildings as the interface draws them: in the label at a sign, in the cards
// of the Herald, in the inspector and in the Almanac. The shapes are the ones the map draws
// (`loadSignPictures`), so a player who has seen one in the book knows it over a roof.
// Decoration beside words that say the same: no name for a screen reader.

import { loadSignPictures, type SignForm, type SignPictureKind } from "@rc/content";

interface Drawn {
  readonly viewBox: string;
  readonly shapes: readonly { readonly points: string; readonly fill: string }[];
}

/** Digits after the point: a hundredth of a pixel at the largest size a sign is shown in. */
const DIGITS = 4;
const drawn = new Map<string, Drawn>();

function pictureOf(kind: SignPictureKind, form: SignForm): Drawn {
  const id = `${kind}/${form}`;
  const known = drawn.get(id);
  if (known !== undefined) return known;
  const { pictures, pointer, border } = loadSignPictures();
  const edge = pictures[kind][form].shapes[0]?.points ?? [];
  // The edge around the plate is the outermost shape; its lowest point is the tip.
  const foot = Math.max(...edge.filter((_, i) => i % 2 === 1).map((y) => -y));
  const half = 0.5 + border;
  const top = 1 + pointer + border;
  const picture: Drawn = {
    viewBox: [-half, -top, 2 * half, top + foot].map((part) => part.toFixed(DIGITS)).join(" "),
    shapes: pictures[kind][form].shapes.map((shape) => ({
      points: shape.points.map((part, i) => (i % 2 === 0 ? part : -part).toFixed(DIGITS)).join(" "),
      fill: `var(--rc-slot-${shape.slot.replaceAll("_", "-")})`,
    })),
  };
  drawn.set(id, picture);
  return picture;
}

export function BuildingSign({ kind, form = "full", class: name }: { readonly kind: SignPictureKind; readonly form?: SignForm; readonly class?: string | undefined }) {
  const picture = pictureOf(kind, form);
  return (
    <svg class={name} viewBox={picture.viewBox} aria-hidden="true" data-building-sign={kind} data-form={form}>
      {picture.shapes.map((shape, i) => (
        <polygon key={i} points={shape.points} style={{ fill: shape.fill }} />
      ))}
    </svg>
  );
}

