import FormControlLabel from '@mui/material/FormControlLabel';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Skeleton from '@mui/material/Skeleton';
import { SELLER_FACET_LIMIT } from '@/constants/catalog';
import { useSellerName } from '@/hooks/useSellerName';

const ANY = '';

interface SellerFacetProps {
  counts: Record<string, number>;
  names: Record<string, string>;
  selectedId?: string;
  onSelect: (sellerId: string | undefined) => void;
}

function SellerLabel({
  sellerId,
  knownName,
  count,
}: {
  sellerId: string;
  knownName?: string;
  count?: number;
}) {
  const name = useSellerName(sellerId, knownName);
  if (name === undefined) return <Skeleton width={120} />;
  return <>{count === undefined ? name : `${name} (${count})`}</>;
}

export function SellerFacet({
  counts,
  names,
  selectedId,
  onSelect,
}: SellerFacetProps) {
  const top = Object.entries(counts)
    .sort(([, a], [, b]) => b - a)
    .slice(0, SELLER_FACET_LIMIT)
    .map(([sellerId]) => sellerId);
  const options =
    selectedId && !top.includes(selectedId) ? [selectedId, ...top] : top;

  return (
    <RadioGroup
      value={selectedId ?? ANY}
      onChange={(event) => onSelect(event.target.value || undefined)}
    >
      <FormControlLabel
        value={ANY}
        control={<Radio size="small" />}
        label="Усі"
      />
      {options.map((sellerId) => (
        <FormControlLabel
          key={sellerId}
          value={sellerId}
          control={<Radio size="small" />}
          label={
            <SellerLabel
              sellerId={sellerId}
              knownName={names[sellerId]}
              count={counts[sellerId]}
            />
          }
        />
      ))}
    </RadioGroup>
  );
}
