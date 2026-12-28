// Home's shortcut tiles, two in a row. Hold one and they all wiggle, like icons on a phone's
// home screen; then drag it and the others slide out of the way.
// The dragging itself (gestures, moving the others, scrolling at the screen's edge, the small
// vibration) comes from react-native-sortables; this file adds the glass look and the wiggle.
import type { LucideIcon } from 'lucide-react-native';
import { useCallback, useEffect, useRef } from 'react';
import { View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type AnimatedRef,
} from 'react-native-reanimated';
import Sortable, { useItemContext } from 'react-native-sortables';

import { Glass, useGlass } from '@/components/app/glass';
import { Skeleton } from '@/components/app/states';
import { Tap } from '@/components/app/tap';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useT } from '@/lib/i18n';

const HEIGHT = 70;
const RADIUS = 22;
const FILL = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

/** `sub` is null while its figure is still loading. */
export type GlassTile = { key: string; icon: LucideIcon; title: string; sub: string | null; onPress: () => void };

type Props = {
  /** Already in the person's own order. */
  tiles: GlassTile[];
  onReorder: (keys: string[]) => void;
  /** Moving tiles: they wiggle and don't open. Ends when a dragged tile is let go, or with Done. */
  editing: boolean;
  onEdit: () => void;
  onEditEnd: () => void;
  /** The page's scroll view, so dragging to its edge scrolls it. */
  scrollRef: AnimatedRef<Animated.ScrollView>;
};

export function GlassTiles({ tiles, onReorder, editing, onEdit, onEditEnd, scrollRef }: Props) {
  // When the dragged tile was let go. That same release also reaches the tile as a tap, after
  // moving mode has already ended, so without this it would open the tile's screen.
  const droppedAt = useRef(0);
  const open = useCallback(
    (tile: GlassTile) => {
      if (!editing && Date.now() - droppedAt.current > 500) tile.onPress();
    },
    [editing],
  );

  const renderItem = useCallback(
    ({ item, index }: { item: GlassTile; index: number }) => {
      const move = (by: number) => {
        const keys = tiles.map((tile) => tile.key);
        const to = index + by;
        if (to < 0 || to >= keys.length) return;
        keys.splice(to, 0, ...keys.splice(index, 1));
        onReorder(keys);
      };
      return <TileFace tile={item} index={index} editing={editing} onOpen={() => open(item)} onMove={move} />;
    },
    [tiles, editing, onReorder, open],
  );

  return (
    <Sortable.Grid
      data={tiles}
      keyExtractor={(tile) => tile.key}
      renderItem={renderItem}
      columns={2}
      rowGap={10}
      columnGap={10}
      // A long hold the first time. While already moving tiles a short one is enough, and a
      // quick swipe over them still scrolls the page.
      dragActivationDelay={editing ? 120 : 420}
      activeItemScale={1.06}
      activeItemShadowOpacity={0} // the tile draws its own shadow
      inactiveItemOpacity={1}
      enableActiveItemSnap={false}
      hapticsEnabled
      scrollableRef={scrollRef}
      onDragStart={onEdit}
      // Letting go saves the order and stops the wiggle: one hold, one move, done. (The arrow
      // buttons for screen readers keep moving mode on, as they move one step at a time.)
      onDragEnd={({ data }) => {
        droppedAt.current = Date.now();
        onReorder(data.map((tile) => tile.key));
        onEditEnd();
      }}
    />
  );
}

function TileFace({ tile, index, editing, onOpen, onMove }: { tile: GlassTile; index: number; editing: boolean; onOpen: () => void; onMove: (by: number) => void }) {
  const t = useT();
  const glass = useGlass();
  const still = useReducedMotion();
  // 0 on the page, 1 under the finger.
  const { activationAnimationProgress: lift } = useItemContext();
  const turn = useSharedValue(0); // degrees

  // Each tile starts a little later than the one before, so they don't all move as one.
  useEffect(() => {
    if (editing && !still) {
      const swing = withRepeat(withTiming(0.9, { duration: 170 }), -1, true);
      turn.set(withDelay(index * 45, withSequence(withTiming(-0.9, { duration: 85 }), swing)));
    } else {
      turn.set(withTiming(0, { duration: 120 }));
    }
  }, [editing, still, index, turn]);

  // The tile under the finger hangs still.
  const wiggle = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get() * (1 - lift.get())}deg` }] }));
  const raised = useAnimatedStyle(() => ({ opacity: lift.get() }));

  return (
    <Animated.View style={wiggle}>
      <Tap
        // While moving tiles, or on the release that ends a drag, a tap must not open the screen.
        onPress={onOpen}
        accessibilityLabel={`${tile.title}, ${tile.sub ?? t('common.loading')}`}
        accessibilityHint={t('home.moveHint')}
        // Holding and dragging doesn't work with a screen reader: offer the moves as actions.
        accessibilityActions={[
          { name: 'activate' },
          { name: 'earlier', label: t('home.moveEarlier') },
          { name: 'later', label: t('home.moveLater') },
        ]}
        onAccessibilityAction={({ nativeEvent: { actionName } }) => {
          if (actionName === 'activate') tile.onPress();
          if (actionName === 'earlier') onMove(-1);
          if (actionName === 'later') onMove(1);
        }}>
        <Glass radius={RADIUS} style={{ height: HEIGHT }}>
          {/* More solid while lifted, so the tiles below don't show through the words. */}
          <Animated.View
            pointerEvents="none"
            style={[FILL, { borderRadius: RADIUS, backgroundColor: glass.lifted, boxShadow: '0px 18px 36px rgba(50,28,10,0.28)' }, raised]}
          />
          <View
            className="flex-1 flex-row items-center gap-[11px] pl-3 pr-2.5"
            // Less motion asked for: a dashed edge says "you can move these" instead of a wiggle.
            style={editing && still ? { borderRadius: RADIUS, borderWidth: 1.5, borderStyle: 'dashed', borderColor: glass.muted } : undefined}>
            <View className="size-[38px] items-center justify-center rounded-[13px]" style={{ backgroundColor: glass.chip }}>
              <Icon as={tile.icon} size={20} strokeWidth={1.9} className="text-foreground" />
            </View>
            <View className="min-w-0 flex-1">
              <Text className="select-none text-sm font-semibold text-foreground" numberOfLines={1}>
                {tile.title}
              </Text>
              {tile.sub === null ? (
                <View className="h-4 justify-center">
                  <Skeleton width={72} height={10} radius={5} />
                </View>
              ) : (
                <Text className="select-none text-xs" style={{ color: glass.muted }} numberOfLines={1}>
                  {tile.sub}
                </Text>
              )}
            </View>
          </View>
        </Glass>
      </Tap>
    </Animated.View>
  );
}
