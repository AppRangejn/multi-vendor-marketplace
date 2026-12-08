import { ErrorState } from './ErrorState';

export function ForbiddenPage() {
  return (
    <ErrorState
      code="403"
      title="Немає доступу"
      description="Ця сторінка недоступна для вашої ролі."
    />
  );
}
