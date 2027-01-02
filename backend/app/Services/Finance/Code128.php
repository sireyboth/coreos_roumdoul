<?php

namespace App\Services\Finance;

/** A Code 128 (set B) barcode as an SVG: English letters, digits and dashes, read by any USB scanner. */
final class Code128
{
    /** Bar and space widths of each symbol, in order of its value; the last one is "stop". */
    private const WIDTHS = [
        '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221',
        '223211', '221132', '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321', '232121', '111323', '131123', '131321',
        '112313', '132113', '132311', '211313', '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331', '231131', '213113', '213311', '213131',
        '311123', '311321', '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114',
        '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111', '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
        '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
    ];

    private const START_B = 104;

    private const STOP = 106;

    public static function svg(string $text): string
    {
        $codes = [self::START_B, ...array_map(fn (string $char) => ord($char) - 32, str_split($text))];
        $sum = 0;
        foreach ($codes as $i => $code) {
            $sum += $code * max($i, 1);
        }
        array_push($codes, $sum % 103, self::STOP);

        // Ten empty units each side: scanners need the quiet space.
        $x = 10;
        $path = '';
        foreach ($codes as $code) {
            foreach (str_split(self::WIDTHS[$code]) as $i => $width) {
                if ($i % 2 === 0) {
                    $path .= "M{$x} 0h{$width}v40h-{$width}z";
                }
                $x += (int) $width;
            }
        }
        $x += 10;

        return "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"{$x}\" height=\"40\" viewBox=\"0 0 {$x} 40\" preserveAspectRatio=\"none\" shape-rendering=\"crispEdges\"><path d=\"{$path}\" fill=\"#000\"/></svg>";
    }
}
