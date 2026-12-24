// "Export attendance": choose this week, the month on the screen or its year, then PDF or Excel.
// The phone's share menu opens with the finished file.
import { FileSpreadsheet, FileText } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { ActionButton } from '@/components/app/action-button';
import { BottomSheet } from '@/components/app/bottom-sheet';
import { Segmented } from '@/components/app/segmented';
import { Text } from '@/components/ui/text';
import { ApiError } from '@/lib/api';
import { fileName, loadReport, rangeOf, reportHtml, reportXlsx, type Period } from '@/lib/attendance-report';
import { useLang, useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { shareExcel, sharePdf } from '@/lib/share-file';
import { dateRange, monthName } from '@/lib/time';

type Format = 'pdf' | 'excel';
type Props = { open: boolean; /** The month on the screen, "2026-12". */ month: string; today: string; onClose: () => void };

export function ExportSheet({ open, onClose, ...props }: Props) {
  return (
    <BottomSheet open={open} onClose={onClose}>
      <ExportOptions {...props} />
    </BottomSheet>
  );
}

function ExportOptions({ month, today }: Pick<Props, 'month' | 'today'>) {
  const t = useT();
  const lang = useLang();
  const { me } = useSession();
  const [period, setPeriod] = useState<Period>('month');
  const [busy, setBusy] = useState<Format | null>(null);
  const [note, setNote] = useState<{ text: string; failed: boolean } | null>(null);
  const range = rangeOf(period, month, today);

  const run = async (format: Format) => {
    setNote(null);
    setBusy(format);
    try {
      const report = await loadReport(range, today, me?.company?.name ?? '');
      if (report.days.length === 0) {
        setNote({ text: t('export.nothing'), failed: false });
      } else if (format === 'pdf') {
        await sharePdf(reportHtml(report, t, lang), fileName(report));
      } else {
        await shareExcel(reportXlsx(report, t, lang), fileName(report));
      }
    } catch (err) {
      // The server's own words when it answered with an error; otherwise making the file failed.
      setNote({ text: err instanceof ApiError ? err.message : t('export.failed'), failed: true });
    }
    setBusy(null);
  };

  return (
    <View className="gap-4 pt-1">
      <View className="px-1">
        <Text accessibilityRole="header" className="text-xl font-bold tracking-tight text-foreground">
          {t('export.title')}
        </Text>
        <Text className="text-[15px] text-muted-foreground">{t('export.choose')}</Text>
      </View>
      <View className="gap-2">
        <Segmented<Period>
          value={period}
          onChange={(next) => {
            setPeriod(next);
            setNote(null);
          }}
          options={[
            { value: 'week', label: t('calendar.thisWeek') },
            { value: 'month', label: monthName(month, lang) },
            { value: 'year', label: t('export.year', { year: month.slice(0, 4) }) },
          ]}
        />
        <Text className="text-center text-[15px] font-medium text-foreground" style={{ fontVariant: ['tabular-nums'] }}>
          {dateRange(range.from, range.to, lang)}
        </Text>
      </View>
      {(busy || note) && (
        <Text accessibilityRole="alert" className={`text-center text-[13px] leading-5 ${note?.failed ? 'text-destructive' : 'text-muted-foreground'}`}>
          {busy ? t('export.preparing') : note?.text}
        </Text>
      )}
      <View className="flex-row gap-3">
        <View className="flex-1">
          <ActionButton text="PDF" icon={FileText} variant="secondary" onPress={() => run('pdf')} busy={busy === 'pdf'} disabled={!!busy} />
        </View>
        <View className="flex-1">
          <ActionButton text="Excel" icon={FileSpreadsheet} variant="secondary" onPress={() => run('excel')} busy={busy === 'excel'} disabled={!!busy} />
        </View>
      </View>
    </View>
  );
}
