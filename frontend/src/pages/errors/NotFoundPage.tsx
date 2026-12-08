import { ErrorState } from './ErrorState';

export function NotFoundPage() {
  return (
    <ErrorState
      code="404"
      title="Сторінку не знайдено"
      description="Можливо, її видалили або посилання некоректне."
    />
  );
}
