import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import { useState } from 'react';
import {
  EXPORT_FORMAT,
  EXPORT_FORMAT_LABEL,
  type ExportFormat,
} from '@/constants/admin';
import { useExportReportMutation } from '@/store/api/admin.api';
import type { PeriodArgs } from '@/types/admin';
import { errorMessage } from '@/utils/api-error';
import { saveFile } from '@/utils/download';

export function ExportButtons({ period }: { period: PeriodArgs }) {
  const [exportReport, { isLoading, originalArgs }] = useExportReportMutation();
  const [error, setError] = useState<string | null>(null);

  const download = async (format: ExportFormat) => {
    setError(null);
    try {
      const file = await exportReport({ ...period, format }).unwrap();
      saveFile(file.body, file.filename, file.contentType);
    } catch (failure) {
      setError(errorMessage(failure));
    }
  };

  return (
    <Stack spacing={1}>
      <Stack direction="row" spacing={1}>
        {Object.values(EXPORT_FORMAT).map((format) => (
          <Button
            key={format}
            variant="outlined"
            startIcon={<FileDownloadOutlined />}
            loading={isLoading && originalArgs?.format === format}
            onClick={() => void download(format)}
          >
            Експорт {EXPORT_FORMAT_LABEL[format]}
          </Button>
        ))}
      </Stack>
      {error && (
        <Alert severity="error" onClose={() => setError(null)}>
          {error}
        </Alert>
      )}
    </Stack>
  );
}
