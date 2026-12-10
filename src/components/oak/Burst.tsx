import { View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

// A ring of small particles flying outward and fading, driven by one shared
// value (0 → 1). Pure UI-thread; used for the newly filled weekly drop.
function Particle({
  progress,
  angle,
  radius,
  size,
  color,
}: {
  progress: SharedValue<number>;
  angle: number;
  radius: number;
  size: number;
  color: string;
}) {
  const style = useAnimatedStyle(() => {
    const p = progress.get();
    // Fade in over the first 15 %, then out.
    const fade = p <= 0 ? 0 : p < 0.15 ? p / 0.15 : Math.max(0, 1 - (p - 0.15) / 0.85);
    return {
      opacity: fade,
      transform: [
        { translateX: Math.cos(angle) * radius * p },
        { translateY: Math.sin(angle) * radius * p },
        { scale: 1 - 0.5 * p },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      className="absolute rounded-full"
      style={[{ width: size, height: size, backgroundColor: color }, style]}
    />
  );
}

export interface BurstProps {
  progress: SharedValue<number>;
  count: number;
  radius: number;
  size: number;
  colors: readonly string[];
}

// Centred on its parent: place it inside a view that is the burst's origin.
export function Burst({ progress, count, radius, size, colors }: BurstProps) {
  return (
    <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
      {Array.from({ length: count }, (_, index) => (
        <Particle
          key={index}
          progress={progress}
          angle={(index / count) * Math.PI * 2}
          radius={radius}
          size={size}
          color={colors[index % colors.length]}
        />
      ))}
    </View>
  );
}
