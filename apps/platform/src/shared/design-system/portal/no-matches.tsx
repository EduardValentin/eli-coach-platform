import { SearchX } from "lucide-react";

import { Button } from "../primitives/button";
import { EmptyState } from "./empty-state";

type NoMatchesProps = {
  onClearFilters?: () => void;
  title: string;
};

export function NoMatches({ onClearFilters, title }: NoMatchesProps) {
  return (
    <EmptyState
      action={
        onClearFilters && (
          <Button
            onClick={onClearFilters}
            size="sm"
            type="button"
            variant="outline"
          >
            Clear filters
          </Button>
        )
      }
      description="Try another filter or search."
      icon={SearchX}
      title={title}
    />
  );
}
