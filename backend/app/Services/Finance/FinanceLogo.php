<?php

namespace App\Services\Finance;

use GdImage;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Logos of the company and its customers, on the private uploads disk. A
 * company's old logo is never deleted: invoices already issued still print it.
 */
class FinanceLogo
{
    public const RULES = ['logo' => ['required', 'file', 'mimes:jpg,jpeg,png,webp', 'max:2048']];

    private const MAX_SIDE = 480;

    private const MAX_PIXELS = 40_000_000;

    public function store(int $companyId, UploadedFile $file): string
    {
        $path = "finance-logos/{$companyId}/".Str::random(32).'.png';
        $this->disk()->put($path, $this->redraw((string) file_get_contents($file->getRealPath())));

        return $path;
    }

    public function delete(?string $path): void
    {
        if ($path) {
            $this->disk()->delete($path);
        }
    }

    /** The picture itself, to put inside a page: no link that could expire on a printed invoice. */
    public function dataUri(?string $path): ?string
    {
        $bytes = $path ? $this->disk()->get($path) : null;

        return $bytes ? 'data:image/png;base64,'.base64_encode($bytes) : null;
    }

    private function disk(): Filesystem
    {
        return Storage::disk(config('filesystems.uploads'));
    }

    /** Decoded and drawn again as a small PNG, so nothing hidden in the file is ever kept (see EmployeePhotoService). */
    private function redraw(string $raw): string
    {
        $info = @getimagesizefromstring($raw);
        if (! $info || $info[0] < 1 || $info[1] < 1 || $info[0] * $info[1] > self::MAX_PIXELS) {
            throw ValidationException::withMessages(['logo' => [__('That file is not a readable image.')]]);
        }
        $source = @imagecreatefromstring($raw);
        if (! $source instanceof GdImage) {
            throw ValidationException::withMessages(['logo' => [__('That file is not a readable image.')]]);
        }

        $scale = min(1, self::MAX_SIDE / max($info[0], $info[1]));
        $width = max(1, (int) round($info[0] * $scale));
        $height = max(1, (int) round($info[1] * $scale));
        $canvas = imagecreatetruecolor($width, $height);
        imagealphablending($canvas, false);
        imagesavealpha($canvas, true);
        imagecopyresampled($canvas, $source, 0, 0, 0, 0, $width, $height, $info[0], $info[1]);

        ob_start();
        imagepng($canvas);

        return (string) ob_get_clean();
    }
}
