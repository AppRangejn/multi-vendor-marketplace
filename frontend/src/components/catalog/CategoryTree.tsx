import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Typography from '@mui/material/Typography';
import type { ReactElement } from 'react';
import type { CategoryNode } from '@/types/catalog';

interface CategoryTreeProps {
  categories: CategoryNode[];
  counts: Record<string, number>;
  selectedId?: string;
  onSelect: (categoryId: string | undefined) => void;
}

const totalOf = (node: CategoryNode, counts: Record<string, number>): number =>
  (counts[node.id] ?? 0) +
  node.children.reduce((sum, child) => sum + totalOf(child, counts), 0);

export function CategoryTree({
  categories,
  counts,
  selectedId,
  onSelect,
}: CategoryTreeProps) {
  const hasCounts = Object.keys(counts).length > 0;
  const renderNode = (node: CategoryNode, depth: number): ReactElement[] => {
    const total = totalOf(node, counts);
    return [
      <ListItemButton
        key={node.id}
        selected={node.id === selectedId}
        onClick={() => onSelect(node.id === selectedId ? undefined : node.id)}
        sx={{ pl: 2 + depth * 2, borderRadius: 1 }}
      >
        <ListItemText primary={node.name} />
        {hasCounts && (
          <Typography variant="caption" color="text.secondary">
            {total}
          </Typography>
        )}
      </ListItemButton>,
      ...node.children.flatMap((child) => renderNode(child, depth + 1)),
    ];
  };

  return (
    <List dense disablePadding aria-label="Категорії">
      <ListItemButton
        selected={!selectedId}
        onClick={() => onSelect(undefined)}
        sx={{ borderRadius: 1 }}
      >
        <ListItemText primary="Усі категорії" />
      </ListItemButton>
      {categories.flatMap((node) => renderNode(node, 0))}
    </List>
  );
}
