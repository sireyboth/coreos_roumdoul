// A big time with − and + beside it. Tap for one step, hold to run.
// Times are minutes from midnight of the day (1500 = 01:00 the next morning, for night shifts).
import { Minus, Plus, type LucideIcon } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';

import { Glass, useGlass } from '@/components/app/glass';
import { Tap } from '@/components/app/tap';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useT } from '@/lib/i18n';
import { clockOf } from '@/lib/time';

const REPEAT_MS = 90;

type Props = { label: string; minutes: number; step: number; min: number; max: number; onChange: (minutes: number) => void };

export function TimeStepper({ label, minutes, step, min, max, onChange }: Props) {
  const t = useT();
  const glass = useGlass();
  const move = (by: number) => {
    const next = Math.max(min, Math.min(max, minutes + by));
    if (next !== minutes) onChange(next);
  };

  return (
    <View className="flex-row items-center justify-between">
      <StepButton icon={Minus} label={t('time.earlier')} off={minutes <= min} onStep={() => move(-step)} />
      <View className="items-center" accessibilityLiveRegion="polite">
        <Text className="text-[13px]" style={{ color: glass.muted }}>
          {label}
        </Text>
        <Text className="text-[52px] font-bold leading-[60px] tracking-tighter text-foreground" style={{ fontVariant: ['tabular-nums'] }}>
          {clockOf(minutes)}
        </Text>
      </View>
      <StepButton icon={Plus} label={t('time.later')} off={minutes >= max} onStep={() => move(step)} />
    </View>
  );
}

function StepButton({ icon, label, off, onStep }: { icon: LucideIcon; label: string; off: boolean; onStep: () => void }) {
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  // The running timer must call the newest onStep: each step makes a new one with the new time.
  const latest = useRef(onStep);
  useEffect(() => {
    latest.current = onStep;
  }, [onStep]);

  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);

  return (
    <Tap
      scaleTo={0.92}
      accessibilityLabel={label}
      accessibilityState={{ disabled: off }}
      onPress={onStep}
      onLongPress={() => {
        stop();
        timer.current = setInterval(() => latest.current(), REPEAT_MS);
      }}
      onPressOut={stop}
      delayLongPress={300}>
      <Glass radius={26} style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.4 : 1 }}>
        <Icon as={icon} size={22} strokeWidth={2.2} className="text-foreground" />
      </Glass>
    </Tap>
  );
}
