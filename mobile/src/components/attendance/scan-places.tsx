// "Where you scanned" on My attendance: a map with a pin per check in / check out and the
// workplace, then one line per scan (time, place, how far from it, QR or GPS). Tap a line or a
// pin's label to open that spot in Google Maps.
// Data: GET /attendance for this one day (the server gives staff only their own days); every
// scan carries the phone's GPS point and the work location it was matched to.
import { MapPin, Navigation } from 'lucide-react-native';
import { useCallback } from 'react';
import { Linking, View } from 'react-native';

import { useGlass } from '@/components/app/glass';
import { Skeleton } from '@/components/app/states';
import { Tap } from '@/components/app/tap';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useLoad } from '@/hooks/use-load';
import { api, type AttendanceDay, type ScanPlace } from '@/lib/api';
import { useTone } from '@/lib/brand';
import { useT } from '@/lib/i18n';

import { PlacesMap, type MapPoint } from './places-map';

type Coords = { latitude: number; longitude: number };

const coordsOf = (lat: string | null | undefined, lng: string | null | undefined): Coords | null =>
  lat != null && lng != null && lat !== '' && lng !== '' ? { latitude: Number(lat), longitude: Number(lng) } : null;

/** Opens the Google Maps app (or the website, when it isn't installed) at this spot. */
const openInMaps = ({ latitude, longitude }: Coords) =>
  void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`);

export function ScanPlaces({ date, employeeId }: { date: string; employeeId: number }) {
  const t = useT();
  const glass = useGlass();
  const palette = useTone();
  const load = useCallback(() => api.attendance.days(employeeId, date, date).then((days) => days[0] ?? null), [employeeId, date]);
  const { data, loading } = useLoad<AttendanceDay | null>(load, `scan-places:${employeeId}:${date}`);

  if (loading && !data) return <Skeleton height={150} radius={18} />;
  const scans = (data?.scans ?? []).filter((entry) => entry.scan);
  if (scans.length === 0) return null;

  const roleColor = { in: palette.green, out: palette.accent, extra: palette.gray };
  const roleLabel = { in: t('home.checkIn'), out: t('home.checkOut'), extra: t('scanPlaces.extra') };

  // Pins: each scan with a GPS point, plus each workplace once.
  const points: MapPoint[] = [];
  const workplaces = new Map<number, NonNullable<ScanPlace['work_location']>>();
  scans.forEach((entry, i) => {
    const scan = entry.scan as ScanPlace;
    const at = coordsOf(scan.latitude, scan.longitude);
    if (at) points.push({ key: `scan-${scan.id}-${i}`, ...at, title: `${roleLabel[entry.role]} ${entry.at.slice(11, 16)}`, subtitle: scan.work_location?.name, color: roleColor[entry.role] });
    if (scan.work_location) workplaces.set(scan.work_location.id, scan.work_location);
  });
  for (const place of workplaces.values()) {
    const at = coordsOf(place.latitude, place.longitude);
    if (at) points.push({ key: `place-${place.id}`, ...at, title: place.name, subtitle: t('scanPlaces.workplace'), color: palette.violet });
  }
  const hasGps = points.some((point) => point.key.startsWith('scan-'));

  return (
    <View className="gap-2.5">
      <Text className="text-[13px] font-semibold text-foreground">{t('scanPlaces.title')}</Text>
      {hasGps && <PlacesMap key={date} points={points} height={170} onOpen={openInMaps} />}
      <View className="gap-0.5">
        {scans.map((entry, i) => {
          const scan = entry.scan as ScanPlace;
          const at = coordsOf(scan.latitude, scan.longitude) ?? coordsOf(scan.work_location?.latitude, scan.work_location?.longitude);
          const how = scan.method === 'qr' ? 'QR' : scan.method === 'gps' ? 'GPS' : t('scanPlaces.addedByHr');
          const details = [
            scan.work_location?.name,
            scan.distance_meters != null ? t('scanPlaces.away', { n: scan.distance_meters }) : scan.latitude == null && (scan.method === 'qr' || scan.method === 'gps') ? t('scanPlaces.noGps') : null,
            how,
          ].filter(Boolean);
          const row = (
            <View className="min-h-[44px] flex-row items-center gap-3 py-1.5">
              <View className="size-2.5 rounded-full" style={{ backgroundColor: roleColor[entry.role] }} />
              <View className="min-w-0 flex-1">
                <Text className="text-[14px] font-medium text-foreground" style={{ fontVariant: ['tabular-nums'] }} numberOfLines={1}>
                  {`${roleLabel[entry.role]}  ${entry.at.slice(11, 16)}`}
                </Text>
                <Text className="text-[12px]" style={{ color: glass.muted }} numberOfLines={2}>
                  {details.join(' · ')}
                </Text>
              </View>
              {at && <Icon as={Navigation} size={15} color={palette.accent} />}
            </View>
          );
          return at ? (
            <Tap key={`${scan.id}-${i}`} onPress={() => openInMaps(at)} accessibilityRole="link" accessibilityLabel={`${roleLabel[entry.role]} ${entry.at.slice(11, 16)}, ${t('scanPlaces.openMaps')}`}>
              {row}
            </Tap>
          ) : (
            <View key={`${scan.id}-${i}`}>{row}</View>
          );
        })}
      </View>
      {!hasGps && (
        <View className="flex-row items-center gap-1.5">
          <Icon as={MapPin} size={13} color={glass.muted} />
          <Text className="flex-1 text-[12px]" style={{ color: glass.muted }}>
            {t('scanPlaces.noPlaces')}
          </Text>
        </View>
      )}
    </View>
  );
}
