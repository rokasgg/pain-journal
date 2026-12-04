import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, Text, useColorScheme, View, type LayoutChangeEvent } from 'react-native';

import { ChoiceChips } from '@/components/flareup/ChoiceChips';
import { BodyAreaIcon } from '@/components/training/BodyAreaIcon';
import { SegmentedChoice } from '@/components/ui/SegmentedChoice';
import {
  areaLabel,
  FLARE_AREA_TILES,
  splitAreaSide,
  withAreaSide,
  type AreaSide,
  type AreaTile,
} from '@/constants/flareUp';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { colors } from '@/lib/theme';
import { haptics } from '@/utils/haptics';

const COLUMNS = 3;
const GAP = 8;

type SideChoice = AreaSide | 'both';

export interface PainAreaGridProps {
  // Stored values: a tile's plain value, optionally prefixed with its side
  // ("Left Shoulders"), plus any older value already saved on the entry.
  value: string[];
  onChange: (value: string[]) => void;
}

interface TileProps {
  tile: AreaTile;
  label: string;
  selected: boolean;
  width: number;
  onPress: () => void;
}

// One tile. Selected state is applied through `style`, never a class swap
// (NativeWind remount gotcha), so light/dark pairs use useColorScheme.
function AreaTileButton({ tile, label, selected, width, onPress }: TileProps) {
  const dark = useColorScheme() === 'dark';
  const ring = dark ? colors.primaryDark : colors.accent;
  const ink = dark ? colors.primaryDark : colors.accent;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className="min-h-[84px] items-center justify-center gap-1.5 rounded-2xl border-2 px-1 py-3"
      style={{
        // Explicit width so a short last row has exactly the same tiles.
        width,
        borderColor: selected ? ring : dark ? colors.borderDark : colors.borderLight,
        backgroundColor: selected ? (dark ? 'rgba(79,122,92,0.2)' : colors.accentMuted) : dark ? colors.surfaceDark : '#FFFFFF',
      }}
    >
      {tile.bodyArea ? (
        <BodyAreaIcon area={tile.bodyArea} size={30} />
      ) : (
        <Ionicons name={tile.fallbackIcon ?? 'body-outline'} size={28} color={ink} />
      )}
      <Text
        className="text-center text-label text-ink dark:text-white"
        style={{ fontWeight: selected ? '700' : '500' }}
        numberOfLines={2}
      >
        {label}
      </Text>
    </Pressable>
  );
}

// "Kur skauda?" as a 3-column grid of body-part tiles (design: the
// body-icon set in assets/body). Multi-select; under the grid, each selected
// area gets an optional Left / Both / Right switch.
export function PainAreaGrid({ value, onChange }: PainAreaGridProps) {
  const { t } = useTranslation();
  const tr = (key: string) => t(key);
  const [gridWidth, setGridWidth] = useState(0);
  const tileWidth = Math.floor((gridWidth - GAP * (COLUMNS - 1)) / COLUMNS);

  const tileValues = new Set(FLARE_AREA_TILES.map((tile) => tile.value));
  const entryFor = (base: string) => value.find((entry) => splitAreaSide(entry).base === base);
  const selectedTiles = FLARE_AREA_TILES.filter((tile) => entryFor(tile.value) !== undefined);
  // Older saved values that have no tile (e.g. "Upper back") stay editable as chips.
  const legacy = value.filter((entry) => !tileValues.has(splitAreaSide(entry).base));

  const toggle = (tile: AreaTile) => {
    haptics.tick();
    const existing = entryFor(tile.value);
    onChange(existing ? value.filter((entry) => entry !== existing) : [...value, tile.value]);
  };

  const setSide = (tile: AreaTile, side: SideChoice) => {
    const existing = entryFor(tile.value);
    if (!existing) return;
    haptics.tick();
    onChange(value.map((entry) => (entry === existing ? withAreaSide(tile.value, side === 'both' ? null : side) : entry)));
  };

  return (
    <View className="gap-3">
      <View
        className="flex-row flex-wrap"
        style={{ gap: GAP }}
        onLayout={(event: LayoutChangeEvent) => setGridWidth(event.nativeEvent.layout.width)}
      >
        {gridWidth > 0 &&
          FLARE_AREA_TILES.map((tile) => (
            <AreaTileButton
              key={tile.value}
              tile={tile}
              label={areaLabel(tile.value, tr)}
              selected={entryFor(tile.value) !== undefined}
              width={tileWidth}
              onPress={() => toggle(tile)}
            />
          ))}
      </View>

      {selectedTiles.length > 0 && (
        <View className="gap-2 rounded-2xl bg-surface p-3 dark:bg-surfaceDark">
          {selectedTiles.map((tile) => {
            const side = splitAreaSide(entryFor(tile.value) ?? tile.value).side ?? 'both';
            return (
              <View key={tile.value} className="flex-row items-center gap-3">
                <Text className="flex-1 text-label font-semibold text-ink dark:text-white" numberOfLines={1}>
                  {areaLabel(tile.value, tr)}
                </Text>
                <View className="w-[210px]">
                  <SegmentedChoice<SideChoice>
                    options={[
                      { value: 'left', label: t('flareUp.sideLeft') },
                      { value: 'both', label: t('flareUp.sideBoth') },
                      { value: 'right', label: t('flareUp.sideRight') },
                    ]}
                    value={side}
                    onChange={(next) => setSide(tile, next)}
                    accessibilityLabel={t('flareUp.sideOf', { area: areaLabel(tile.value, tr) })}
                  />
                </View>
              </View>
            );
          })}
        </View>
      )}

      {legacy.length > 0 && (
        <ChoiceChips
          options={legacy.map((entry) => ({ value: entry, label: areaLabel(entry, tr) }))}
          value={legacy}
          onChange={(next) => onChange([...value.filter((entry) => !legacy.includes(entry)), ...next])}
        />
      )}
    </View>
  );
}
