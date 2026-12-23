// Draws a QR code the server already worked out: one string per row, "1" = dark.
import Svg, { Path } from 'react-native-svg';

export function QrCode({ rows, size, color, label }: { rows: string[]; size: number; color: string; label: string }) {
  // Neighbouring dark squares become one long box, so no hairlines show between them.
  const path = rows.flatMap((row, y) => [...row.matchAll(/1+/g)].map((run) => `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`)).join('');
  return (
    <Svg accessibilityLabel={label} width={size} height={size} viewBox={`0 0 ${rows.length} ${rows.length}`}>
      <Path d={path} fill={color} />
    </Svg>
  );
}
