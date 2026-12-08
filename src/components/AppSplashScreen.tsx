import { Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { OakTree } from '@/components/OakTree';

const OAK_SIZE = 200;

// Full-grown oak (stage 5) as the brand mark — the user's own stage isn't
// known yet while the splash is up.
// `instant` skips the fade-in: used when the splash is shown a second time as
// a cover (root layout, pending redirect), so the oak doesn't re-blink.
export function AppSplashScreen({ instant = false }: { instant?: boolean }) {
  return (
    <View className="flex-1 items-center justify-center bg-background dark:bg-backgroundDark">
      <Animated.View entering={instant ? undefined : FadeIn.duration(250)}>
        <OakTree stage={5} size={OAK_SIZE} />
      </Animated.View>
      <Text className="text-4xl font-bold text-black dark:text-white">Oakwise</Text>
    </View>
  );
}
