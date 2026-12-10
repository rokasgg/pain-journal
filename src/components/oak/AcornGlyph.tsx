import Svg, { Ellipse, G } from 'react-native-svg';

// The oak's acorn, drawn exactly like the ones on the Mighty oak
// (stages/OakMighty.tsx): a tan nut with a brown cap 2.7 above it.
export const ACORN_NUT = '#C49A5A';
export const ACORN_CAP = '#7A563D';

// In oak-canvas units: the nut is centred on (0, 0), the cap on (0, −2.7).
// The viewBox leaves a little room around both.
export const ACORN_VIEW_BOX = { x: -4, y: -5, w: 8, h: 9 };
/** The cap's centre as a fraction of the glyph box (the new acorn grows from here). */
/** The cap's centre in acorn units (the new acorn grows from here). */
export const ACORN_CAP_CENTER = { x: 0, y: -2.7 };
export const ACORN_CAP_ORIGIN = {
  x: (0 - ACORN_VIEW_BOX.x) / ACORN_VIEW_BOX.w,
  y: (-2.7 - ACORN_VIEW_BOX.y) / ACORN_VIEW_BOX.h,
};

// The raw shapes, for drawing inside an existing <Svg> (the tree's own).
export function AcornShape() {
  return (
    <G>
      <Ellipse cx={0} cy={0} rx={2.6} ry={3.2} fill={ACORN_NUT} />
      <Ellipse cx={0} cy={-2.7} rx={3} ry={1.8} fill={ACORN_CAP} />
    </G>
  );
}

export function AcornGlyph({ height }: { height: number }) {
  const { x, y, w, h } = ACORN_VIEW_BOX;
  return (
    <Svg width={(height * w) / h} height={height} viewBox={`${x} ${y} ${w} ${h}`}>
      <AcornShape />
    </Svg>
  );
}
