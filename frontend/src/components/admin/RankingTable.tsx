import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';

export interface RankingColumn<T> {
  label: string;
  numeric?: boolean;
  render: (row: T) => ReactNode;
}

interface RankingTableProps<T> {
  title: string;
  rows: readonly T[];
  rowKey: (row: T) => string;
  columns: readonly RankingColumn<T>[];
  empty: string;
  ranked?: boolean;
  offset?: number;
}

export function RankingTable<T>({
  title,
  rows,
  rowKey,
  columns,
  empty,
  ranked = true,
  offset = 0,
}: RankingTableProps<T>) {
  return (
    <TableContainer component={Paper} variant="outlined">
      <Typography
        variant="subtitle1"
        component="h2"
        sx={{ px: 2, pt: 1.5, fontWeight: 600 }}
      >
        {title}
      </Typography>
      {rows.length === 0 ? (
        <Typography color="text.secondary" sx={{ p: 2 }}>
          {empty}
        </Typography>
      ) : (
        <Table size="small" aria-label={title}>
          <TableHead>
            <TableRow>
              {ranked && <TableCell sx={{ width: 40 }}>#</TableCell>}
              {columns.map((column) => (
                <TableCell
                  key={column.label}
                  align={column.numeric ? 'right' : 'left'}
                >
                  {column.label}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row, index) => (
              <TableRow key={rowKey(row)}>
                {ranked && <TableCell>{offset + index + 1}</TableCell>}
                {columns.map((column) => (
                  <TableCell
                    key={column.label}
                    align={column.numeric ? 'right' : 'left'}
                    sx={
                      column.numeric
                        ? {
                            fontVariantNumeric: 'tabular-nums',
                            whiteSpace: 'nowrap',
                          }
                        : undefined
                    }
                  >
                    {column.render(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </TableContainer>
  );
}
