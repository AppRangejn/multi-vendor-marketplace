import Add from '@mui/icons-material/Add';
import DeleteOutlined from '@mui/icons-material/DeleteOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import Paper from '@mui/material/Paper';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { type ReactElement, useMemo, useState } from 'react';
import {
  CategoryDialog,
  type CategoryFormValues,
} from '@/components/admin/CategoryDialog';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { QueryError } from '@/components/feedback/QueryError';
import { ADMIN_LIMITS } from '@/constants/validation';
import {
  useCreateCategoryMutation,
  useDeleteCategoryMutation,
  useUpdateCategoryMutation,
} from '@/store/api/admin.api';
import { useGetCategoriesQuery } from '@/store/api/catalog.api';
import type { CategoryNode } from '@/types/catalog';
import { errorMessage } from '@/utils/api-error';
import { descendantIds, flattenCategories } from '@/utils/categories';

type Editing =
  | { mode: 'create'; values: CategoryFormValues }
  | { mode: 'edit'; node: CategoryNode; values: CategoryFormValues };

const EMPTY: CategoryFormValues = { name: '', slug: '', parentId: '' };

export function AdminCategoriesPage() {
  const { data, error, refetch } = useGetCategoriesQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const [createCategory] = useCreateCategoryMutation();
  const [updateCategory] = useUpdateCategoryMutation();
  const [deleteCategory, { isLoading: deleting }] = useDeleteCategoryMutation();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [removing, setRemoving] = useState<CategoryNode | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const flat = useMemo(() => flattenCategories(data ?? []), [data]);

  const parentsFor = (target: Editing) => {
    const excluded =
      target.mode === 'edit' ? descendantIds(target.node) : new Set<string>();
    return flat.filter(
      (category) =>
        category.depth < ADMIN_LIMITS.CATEGORY_MAX_DEPTH - 1 &&
        !excluded.has(category.id),
    );
  };

  const remove = async () => {
    if (!removing) return;
    setActionError(null);
    try {
      await deleteCategory(removing.id).unwrap();
    } catch (failure) {
      setActionError(errorMessage(failure));
    }
    setRemoving(null);
  };

  const renderNodes = (
    nodes: readonly CategoryNode[],
    depth: number,
  ): ReactElement[] =>
    nodes.flatMap((node) => [
      <ListItem
        key={node.id}
        divider
        sx={{ pl: 2 + depth * 3 }}
        secondaryAction={
          <Stack direction="row" spacing={0.5}>
            {depth < ADMIN_LIMITS.CATEGORY_MAX_DEPTH - 1 && (
              <Tooltip title="Додати підкатегорію">
                <IconButton
                  aria-label={`Додати підкатегорію в «${node.name}»`}
                  onClick={() =>
                    setEditing({
                      mode: 'create',
                      values: { ...EMPTY, parentId: node.id },
                    })
                  }
                >
                  <Add />
                </IconButton>
              </Tooltip>
            )}
            <Tooltip title="Редагувати">
              <IconButton
                aria-label={`Редагувати «${node.name}»`}
                onClick={() =>
                  setEditing({
                    mode: 'edit',
                    node,
                    values: {
                      name: node.name,
                      slug: node.slug,
                      parentId: node.parentId ?? '',
                    },
                  })
                }
              >
                <EditOutlined />
              </IconButton>
            </Tooltip>
            <Tooltip title="Видалити">
              <IconButton
                aria-label={`Видалити «${node.name}»`}
                onClick={() => setRemoving(node)}
              >
                <DeleteOutlined />
              </IconButton>
            </Tooltip>
          </Stack>
        }
      >
        <ListItemText primary={node.name} secondary={node.slug} />
      </ListItem>,
      ...renderNodes(node.children, depth + 1),
    ]);

  return (
    <Stack spacing={2}>
      <Stack
        direction="row"
        sx={{ justifyContent: 'space-between', alignItems: 'center' }}
      >
        <Typography variant="h5" component="h1">
          Категорії
        </Typography>
        <Button
          variant="contained"
          startIcon={<Add />}
          onClick={() => setEditing({ mode: 'create', values: EMPTY })}
        >
          Нова категорія
        </Button>
      </Stack>
      {actionError && (
        <Alert severity="error" onClose={() => setActionError(null)}>
          {actionError}
        </Alert>
      )}
      {error ? (
        <QueryError error={error} onRetry={() => void refetch()} />
      ) : !data ? (
        <Skeleton variant="rounded" height={240} />
      ) : data.length === 0 ? (
        <Typography color="text.secondary" sx={{ py: 4 }}>
          Категорій ще немає.
        </Typography>
      ) : (
        <Paper variant="outlined">
          <List disablePadding aria-label="Дерево категорій">
            {renderNodes(data, 0)}
          </List>
        </Paper>
      )}
      {editing && (
        <CategoryDialog
          title={
            editing.mode === 'create'
              ? 'Нова категорія'
              : 'Редагування категорії'
          }
          initialValues={editing.values}
          parents={parentsFor(editing)}
          onSubmit={(input) =>
            editing.mode === 'create'
              ? createCategory(input).unwrap()
              : updateCategory({ id: editing.node.id, body: input }).unwrap()
          }
          onClose={() => setEditing(null)}
        />
      )}
      {removing && (
        <ConfirmDialog
          open
          title="Видалити категорію?"
          text={`«${removing.name}» буде видалено. Категорію з товарами або підкатегоріями видалити не можна.`}
          confirmLabel="Видалити"
          danger
          loading={deleting}
          onConfirm={() => void remove()}
          onClose={() => setRemoving(null)}
        />
      )}
    </Stack>
  );
}
