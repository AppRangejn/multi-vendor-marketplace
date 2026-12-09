import Pagination from '@mui/material/Pagination';

interface ListPaginationProps {
  total: number | undefined;
  pageSize: number;
  page: number;
  onChange: (page: number) => void;
}

export function ListPagination({
  total,
  pageSize,
  page,
  onChange,
}: ListPaginationProps) {
  const count =
    total === undefined ? 1 : Math.max(1, Math.ceil(total / pageSize));
  if (count <= 1) return null;
  return (
    <Pagination
      count={count}
      page={page}
      onChange={(_event, next) => onChange(next)}
      sx={{ alignSelf: 'center' }}
    />
  );
}
