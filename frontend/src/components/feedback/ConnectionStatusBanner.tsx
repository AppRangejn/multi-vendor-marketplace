import Alert from '@mui/material/Alert';
import Collapse from '@mui/material/Collapse';
import { CONNECTION_STATUS } from '@/constants/realtime';
import { useAppSelector } from '@/hooks/store';
import { selectConnectionStatus } from '@/store/slices/realtime.slice';

export function ConnectionStatusBanner() {
  const status = useAppSelector(selectConnectionStatus);
  return (
    <Collapse in={status === CONNECTION_STATUS.RECONNECTING} unmountOnExit>
      <Alert severity="warning" square role="status">
        З’єднання втрачено. Перепідключаємось, дані оновляться автоматично.
      </Alert>
    </Collapse>
  );
}
