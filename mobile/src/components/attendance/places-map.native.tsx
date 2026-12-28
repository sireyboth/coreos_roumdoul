// The map behind "Where you scanned": a pin for each scan and one for the workplace.
// Android draws Google Maps; iPhone draws Apple Maps (Google on iPhone needs its own SDK and
// key, and doesn't run in Expo Go). The web preview uses places-map.tsx instead.
import { Platform, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

import type { MapPoint } from './places-map';

export function PlacesMap({ points, height, onOpen }: { points: MapPoint[]; height: number; onOpen: (point: MapPoint) => void }) {
  if (points.length === 0) return null;
  return (
    <View style={{ height, borderRadius: 18, overflow: 'hidden' }}>
      <MapView
        style={{ flex: 1 }}
        initialRegion={regionFor(points)}
        // Still inside a scrolling page: a finger dragging over the map should scroll the page.
        // Tap a pin to open it in Google Maps, where moving around is easy.
        scrollEnabled={false}
        zoomEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        // Android: a light bitmap of the map, cheap inside a list.
        liteMode={Platform.OS === 'android'}>
        {points.map((point) => (
          <Marker
            key={point.key}
            coordinate={{ latitude: point.latitude, longitude: point.longitude }}
            title={point.title}
            description={point.subtitle}
            pinColor={point.color}
            onCalloutPress={() => onOpen(point)}
          />
        ))}
      </MapView>
    </View>
  );
}

/** Every point in view with some room around it; a single point gets about a street block. */
function regionFor(points: MapPoint[]) {
  const lats = points.map((p) => p.latitude);
  const lngs = points.map((p) => p.longitude);
  const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: Math.max((maxLat - minLat) * 1.8, 0.004),
    longitudeDelta: Math.max((maxLng - minLng) * 1.8, 0.004),
  };
}
