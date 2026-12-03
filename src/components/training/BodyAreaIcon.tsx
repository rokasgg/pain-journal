import { Ionicons } from '@expo/vector-icons';
import type { FC } from 'react';
import { useColorScheme } from 'react-native';
import type { SvgProps } from 'react-native-svg';

import BodyBack from '../../../assets/body/body-back.svg';
import BodyChest from '../../../assets/body/body-chest.svg';
import BodyFoot from '../../../assets/body/body-foot.svg';
import BodyGlutes from '../../../assets/body/body-glutes.svg';
import BodyHip from '../../../assets/body/body-hip.svg';
import BodyKnee from '../../../assets/body/body-knee.svg';
import BodyNeck from '../../../assets/body/body-neck.svg';
import BodyQuads from '../../../assets/body/body-quads.svg';
import BodyShin from '../../../assets/body/body-shin.svg';
import BodyShoulderBlades from '../../../assets/body/body-shoulder-blades.svg';
import BodyShoulders from '../../../assets/body/body-shoulders.svg';
import BodyTrapezius from '../../../assets/body/body-trapezius.svg';
import type { BodyArea } from '@/lib/exerciseBodyArea';
import { colors } from '@/lib/theme';

// The art uses `currentColor`, so one `color` prop recolours each icon.
const ICONS: Record<BodyArea, FC<SvgProps>> = {
  neck: BodyNeck,
  trapezius: BodyTrapezius,
  shoulders: BodyShoulders,
  chest: BodyChest,
  shoulder_blades: BodyShoulderBlades,
  lower_back: BodyBack,
  hip: BodyHip,
  glutes: BodyGlutes,
  quads: BodyQuads,
  knee: BodyKnee,
  shin: BodyShin,
  foot: BodyFoot,
};

export interface BodyAreaIconProps {
  // null = no matching icon (unknown text, or arms/head): a generic barbell.
  area: BodyArea | null;
  size?: number;
}

// Decorative: the row's subtitle already names the muscle group. Colour comes
// from the theme by scheme (SVG can't take className).
export function BodyAreaIcon({ area, size = 28 }: BodyAreaIconProps) {
  const scheme = useColorScheme();
  const ink = scheme === 'dark' ? colors.primaryDark : colors.accent;

  if (!area) return <Ionicons name="barbell-outline" size={18} color={ink} />;

  const Icon = ICONS[area];
  return <Icon width={size} height={size} color={ink} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />;
}
