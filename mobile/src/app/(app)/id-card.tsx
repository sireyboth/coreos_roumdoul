// Your ID card, front and back (approved design "4. ID card"). Tap it to turn it over.
// What is on it, the QR code included, comes from the server, the same as on the printed card.
import { Download, RefreshCw } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Platform, Pressable, ScrollView, View, type ViewInstance } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { ActionButton } from '@/components/app/action-button';
import { Avatar } from '@/components/app/avatar';
import { GlassBackdrop } from '@/components/app/glass-backdrop';
import { QrCode } from '@/components/app/qr-code';
import { ScreenHeader } from '@/components/app/screen-header';
import { ErrorState, Skeleton } from '@/components/app/states';
import { EspressoKbach } from '@/components/brand/espresso-kbach';
import { Text } from '@/components/ui/text';
import { useLoad } from '@/hooks/use-load';
import { api, type IdCard } from '@/lib/api';
import { ESPRESSO_TOP, GOLD_KBACH } from '@/lib/brand';
import { useT } from '@/lib/i18n';
import { savePhotos } from '@/lib/save-photos';
import { useSession } from '@/lib/session';

const WIDTH = 290;
const HEIGHT = 464;
// The card is espresso in light and dark mode alike, so its colours are fixed.
const CREAM = '#FBF3E6';
const SAND = '#D9C3A5';
const PAPER = '#FFF9EF';

export default function IdCardScreen() {
  const { me } = useSession();
  // The (app) layout only opens screens for people with an employee record.
  return me?.employee ? <Card employeeId={me.employee.id} /> : null;
}

function Card({ employeeId }: { employeeId: number }) {
  const t = useT();
  const load = useCallback(() => api.idCard.get(employeeId), [employeeId]);
  const { data: card, error, loading, reload } = useLoad(load, 'id-card');
  const [back, setBack] = useState(false);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<{ text: string; failed: boolean } | null>(null);
  const frontPicture = useRef<ViewInstance>(null);
  const backPicture = useRef<ViewInstance>(null);

  // 0 = front, 1 = back.
  const turn = useSharedValue(0);
  const flip = () => {
    turn.set(withSpring(back ? 0 : 1, { mass: 1, damping: 14, stiffness: 90 }));
    setBack(!back);
  };

  const save = async () => {
    if (Platform.OS === 'web') return setNote({ text: t('idCard.saveWeb'), failed: false });
    setSaving(true);
    setNote(null);
    try {
      const saved = await savePhotos([
        { view: frontPicture, name: 'id-card-front' },
        { view: backPicture, name: 'id-card-back' },
      ]);
      setNote({ text: t(saved ? 'idCard.saved' : 'idCard.photosOff'), failed: !saved });
    } catch {
      setNote({ text: t('idCard.saveFailed'), failed: true });
    } finally {
      setSaving(false);
    }
  };

  return (
    <View className="flex-1 bg-background">
      {card && (
        <>
          <PictureSide view={frontPicture}>
            <Front card={card} shine={false} />
          </PictureSide>
          <PictureSide view={backPicture}>
            <Back card={card} />
          </PictureSide>
          <View className="absolute inset-0 bg-background" />
        </>
      )}
      <GlassBackdrop />
      <ScrollView contentContainerClassName="pb-10" showsVerticalScrollIndicator={false}>
        <ScreenHeader title={t('idCard.title')} subtitle={t('idCard.subtitle')} />
        {loading ? (
          <View className="items-center">
            <Skeleton width={WIDTH} height={HEIGHT} radius={28} />
          </View>
        ) : !card ? (
          <ErrorState message={error ?? ''} onRetry={reload} />
        ) : (
          <View className="gap-5 px-4">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('idCard.turn')}
              accessibilityValue={{ text: t(back ? 'idCard.back' : 'idCard.front') }}
              onPress={flip}
              className="self-center"
              style={{ width: WIDTH, height: HEIGHT }}>
              <Side turn={turn}>
                <Front card={card} />
              </Side>
              <Side turn={turn} isBack>
                <Back card={card} />
              </Side>
            </Pressable>
            <View className="flex-row gap-2.5">
              <View className="flex-1">
                <ActionButton text={t(back ? 'idCard.front' : 'idCard.back')} icon={RefreshCw} variant="secondary" onPress={flip} />
              </View>
              <View className="flex-1">
                <ActionButton text={t('idCard.saveJpg')} icon={Download} busy={saving} onPress={save} />
              </View>
            </View>
            {note && (
              <Text accessibilityRole="alert" className={`text-center text-sm ${note.failed ? 'text-destructive' : 'text-muted-foreground'}`}>
                {note.text}
              </Text>
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

/** One side of the card. It is hidden from half way round, when it faces away. */
function Side({ turn, isBack = false, children }: { turn: SharedValue<number>; isBack?: boolean; children: React.ReactNode }) {
  const style = useAnimatedStyle(() => ({
    opacity: turn.get() > 0.5 === isBack ? 1 : 0,
    transform: [{ perspective: 1300 }, { rotateY: `${(turn.get() - (isBack ? 1 : 0)) * 180}deg` }],
  }));
  return (
    <Animated.View style={[{ position: 'absolute', width: WIDTH, height: HEIGHT, borderRadius: 28, boxShadow: '0px 18px 40px rgba(40,20,8,0.32)' }, style]}>
      <View className="flex-1 overflow-hidden rounded-[28px]">
        <EspressoKbach pattern={0.2} />
        {children}
      </View>
    </Animated.View>
  );
}

/**
 * A flat copy of one side, only there to be photographed: the visible card may be half turned
 * and has round corners, which a JPG would fill with black. It sits on the screen behind the
 * background, because an iPhone can return an empty picture of a view outside the screen.
 */
function PictureSide({ view, children }: { view: RefObject<ViewInstance | null>; children: React.ReactNode }) {
  return (
    <View ref={view} collapsable={false} aria-hidden pointerEvents="none" className="absolute left-0 top-0 overflow-hidden" style={{ width: WIDTH, height: HEIGHT }}>
      <EspressoKbach pattern={0.2} />
      {children}
    </View>
  );
}

function Front({ card, shine = true }: { card: IdCard; shine?: boolean }) {
  const t = useT();
  return (
    <>
      {shine && <Shine />}
      <View className="flex-1 items-center p-[22px]">
        <View className="w-full flex-row items-center justify-between gap-3">
          <Text className="min-w-0 flex-1 text-[15px] font-bold" style={{ color: CREAM }} numberOfLines={2}>
            {card.company}
          </Text>
          <Text className="text-right text-[10px] leading-[13px]" style={{ color: SAND }}>
            {card.tagline.join('\n')}
          </Text>
        </View>
        <View className="mt-5 rounded-full" style={{ borderWidth: 3, borderColor: GOLD_KBACH, backgroundColor: '#54341F' }}>
          <Avatar name={card.name} photo={card.photo_url} size={122} color={GOLD_KBACH} />
        </View>
        <Text className="mt-4 text-center text-2xl font-bold leading-8 tracking-tight" style={{ color: CREAM }} numberOfLines={2}>
          {card.name}
        </Text>
        {!!card.job_title && (
          <Text className="text-center text-sm font-semibold" style={{ color: GOLD_KBACH }} numberOfLines={1}>
            {card.job_title}
          </Text>
        )}
        {!!card.department && (
          <Text className="text-center text-[13px]" style={{ color: SAND }} numberOfLines={1}>
            {card.department}
          </Text>
        )}
        <View className="mt-auto w-full flex-row items-end justify-between">
          <View className="gap-2">
            <Field label={t('profile.employeeId')} value={card.employee_code} />
            <Field label={t('idCard.joined')} value={card.hire_date} />
          </View>
          <Qr rows={card.qr} size={70} padding={9} />
        </View>
      </View>
    </>
  );
}

function Back({ card }: { card: IdCard }) {
  const t = useT();
  return (
    <View className="flex-1 items-center px-6 py-7">
      <Text className="text-center text-lg font-bold" style={{ color: CREAM }} numberOfLines={2}>
        {card.company}
      </Text>
      {card.contacts.length > 0 && (
        <View className="mt-5 items-center gap-1">
          <Text className="mb-1 text-xs font-semibold" style={{ color: GOLD_KBACH }}>
            {t('idCard.contact')}
          </Text>
          {card.contacts.map((contact) => (
            <Text key={contact} className="text-center text-sm" style={{ color: CREAM }} numberOfLines={1}>
              {contact}
            </Text>
          ))}
        </View>
      )}
      <View className="my-auto items-center gap-3">
        <Qr rows={card.qr} size={150} padding={15} />
        <Text className="text-[13px]" style={{ color: SAND }}>
          {t('idCard.scan')}
        </Text>
      </View>
    </View>
  );
}

function Field({ label, value }: { label: string; value: string | null }) {
  return (
    <View>
      <Text className="text-[11px]" style={{ color: SAND }}>
        {label}
      </Text>
      <Text className="text-base font-bold" style={{ color: CREAM }}>
        {value ?? '-'}
      </Text>
    </View>
  );
}

/** The light border around it is part of the code: scanners need it to find the edges. */
function Qr({ rows, size, padding }: { rows: string[]; size: number; padding: number }) {
  const t = useT();
  return (
    <View className="rounded-2xl" style={{ padding, backgroundColor: PAPER }}>
      <QrCode rows={rows} size={size} color={ESPRESSO_TOP} label={t('idCard.qr')} />
    </View>
  );
}

/** A soft line of light that crosses the front now and then. */
function Shine() {
  const still = useReducedMotion();
  const x = useSharedValue(-WIDTH);
  useEffect(() => {
    if (still) return;
    x.set(withRepeat(withDelay(2600, withTiming(WIDTH, { duration: 2000, easing: Easing.inOut(Easing.quad) })), -1));
    return () => cancelAnimation(x);
  }, [still, x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { rotate: '18deg' }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: -60, bottom: -60, left: 80, width: 130 }, style]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="card-shine" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#FFE8BE" stopOpacity={0} />
            <Stop offset="0.5" stopColor="#FFE8BE" stopOpacity={0.2} />
            <Stop offset="1" stopColor="#FFE8BE" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#card-shine)" />
      </Svg>
    </Animated.View>
  );
}
