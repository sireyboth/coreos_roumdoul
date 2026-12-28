// Web preview stand-in for places-map.native.tsx: react-native-maps has no web version, so the
// web shows only the list below the map (each row still opens Google Maps).

/** One pin: a scan, or the workplace it was matched to. */
export type MapPoint = { key: string; latitude: number; longitude: number; title: string; subtitle?: string; color: string };

export function PlacesMap(_props: { points: MapPoint[]; height: number; onOpen: (point: MapPoint) => void }) {
  return null;
}
