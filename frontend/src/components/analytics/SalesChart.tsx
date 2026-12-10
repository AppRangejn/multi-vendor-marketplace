import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { LineChart } from '@mui/x-charts/LineChart';
import type { SalesChart as SalesChartData } from '@/types/seller';
import { formatDate } from '@/utils/date';
import { formatMajorCompact, formatMoney, toMajor } from '@/utils/money';
import { ChangeBadge } from './ChangeBadge';

export function SalesChart({
  data,
  title,
}: {
  data: SalesChartData;
  title: string;
}) {
  const labels = data.current.days.map((day) =>
    formatDate(`${day.day}T00:00:00Z`),
  );
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack spacing={1}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          sx={{
            justifyContent: 'space-between',
            alignItems: { sm: 'baseline' },
          }}
        >
          <Typography
            variant="subtitle1"
            component="h2"
            sx={{ fontWeight: 600 }}
          >
            {title}
          </Typography>
          <Stack sx={{ alignItems: { sm: 'flex-end' } }}>
            <Typography sx={{ fontWeight: 700 }}>
              {formatMoney(data.current.totals.netAmount)}
            </Typography>
            <ChangeBadge percent={data.change.netAmount} />
          </Stack>
        </Stack>
        <LineChart
          height={280}
          xAxis={[{ scaleType: 'point', data: labels }]}
          yAxis={[{ width: 'auto', valueFormatter: formatMajorCompact }]}
          series={[
            {
              id: 'current',
              label: 'Поточні 30 днів',
              data: data.current.days.map((day) => toMajor(day.netAmount)),
              color: '#1f5eff',
              showMark: false,
            },
            {
              id: 'previous',
              label: 'Попередні 30 днів',
              data: data.previous.days.map((day) => toMajor(day.netAmount)),
              color: '#9aa4b2',
              showMark: false,
            },
          ]}
        />
      </Stack>
    </Paper>
  );
}
