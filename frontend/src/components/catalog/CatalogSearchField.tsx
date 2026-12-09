import SearchIcon from '@mui/icons-material/Search';
import InputAdornment from '@mui/material/InputAdornment';
import TextField from '@mui/material/TextField';
import { useEffect, useRef, useState } from 'react';
import { SEARCH_DEBOUNCE_MS } from '@/constants/catalog';
import { SEARCH_LIMITS } from '@/constants/validation';

interface CatalogSearchFieldProps {
  value?: string;
  onSearch: (q: string | undefined) => void;
}

export function CatalogSearchField({
  value = '',
  onSearch,
}: CatalogSearchFieldProps) {
  const [input, setInput] = useState(value);
  const [synced, setSynced] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  if (value !== synced) {
    setSynced(value);
    if (input.trim() !== value) setInput(value);
  }

  useEffect(() => () => clearTimeout(timer.current), []);

  const change = (next: string) => {
    setInput(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const q = next.trim();
      if (q !== value) onSearch(q || undefined);
    }, SEARCH_DEBOUNCE_MS);
  };

  return (
    <TextField
      type="search"
      placeholder="Пошук товарів"
      value={input}
      onChange={(event) => change(event.target.value)}
      slotProps={{
        htmlInput: {
          maxLength: SEARCH_LIMITS.QUERY_MAX_LENGTH,
          'aria-label': 'Пошук товарів',
        },
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon fontSize="small" />
            </InputAdornment>
          ),
        },
      }}
    />
  );
}
