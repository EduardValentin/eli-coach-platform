import {
  ResponsiveSheetDialog,
  SheetDialogHeader,
} from "~/shared/design-system/layout";
import type { RowMenuAction } from "~/shared/design-system/primitives";
import { Pencil, Trash2 } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type RefObject,
} from "react";

import type { FoodView } from "~/bounded-contexts/programs/nutrition-library/public/foods";
import type { SwapGroupView } from "~/bounded-contexts/programs/nutrition-library/public/swap-groups";

import { SwapGroupDeleteConfirmation } from "./swap-group-delete-confirmation";
import { SwapGroupForm } from "./swap-group-form";
import { SwapGroupList } from "./swap-group-list";

type Dismissal = NonNullable<
  ComponentProps<typeof ResponsiveSheetDialog>["dismissal"]
>;

type View =
  { showing: "list" } | { showing: "form"; swapGroup: SwapGroupView | null };

type Deletion = { swapGroup: SwapGroupView; confirming: boolean };

type FocusTarget =
  | { on: "title" }
  | { on: "group-name" }
  | { on: "new-swap-group" }
  | { on: "row-menu"; swapGroupId: string };

const LIST: View = { showing: "list" };

type SwapGroupsDialogProps = {
  foods: readonly FoodView[];
  swapGroups: readonly SwapGroupView[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  returnFocusTo: RefObject<HTMLButtonElement | null>;
};

function titleOf(view: View): string {
  if (view.showing === "list") return "Swap groups";

  return view.swapGroup ? "Edit swap group" : "New swap group";
}

export function SwapGroupsDialog({
  foods,
  swapGroups,
  open,
  onOpenChange,
  returnFocusTo,
}: SwapGroupsDialogProps) {
  const title = useRef<HTMLHeadingElement>(null);
  const groupName = useRef<HTMLInputElement>(null);
  const newSwapGroup = useRef<HTMLButtonElement>(null);
  const rowMenus = useRef(new Map<string, HTMLButtonElement>());
  const focusAfterChange = useRef<FocusTarget | null>(null);
  const focusAfterDeletion = useRef<HTMLElement>(null);
  const [view, setView] = useState<View>(LIST);
  const [deletion, setDeletion] = useState<Deletion | null>(null);
  const [dismissal, setDismissal] = useState<Dismissal>("allowed");
  const [shownOpen, setShownOpen] = useState(open);

  if (shownOpen !== open) {
    setShownOpen(open);
    if (open) setView(LIST);
  }

  useEffect(() => {
    const target = focusAfterChange.current;
    if (target === null) return;
    focusAfterChange.current = null;

    const elementAt = (): HTMLElement | null | undefined => {
      switch (target.on) {
        case "title":
          return title.current;
        case "group-name":
          return groupName.current;
        case "new-swap-group":
          return newSwapGroup.current;
        case "row-menu":
          return rowMenus.current.get(target.swapGroupId);
      }
    };
    (elementAt() ?? title.current)?.focus();
  }, [view]);

  const show = (next: View, focus: FocusTarget) => {
    focusAfterChange.current = focus;
    setView(next);
  };

  const closeConfirmation = (
    { swapGroup }: Deletion,
    focus: HTMLElement | null | undefined,
  ) => {
    focusAfterDeletion.current = focus ?? title.current;
    setDeletion({ swapGroup, confirming: false });
  };

  const rowActionsOf = (swapGroup: SwapGroupView): RowMenuAction[] => [
    {
      icon: Pencil,
      label: "Edit",
      name: "edit",
      onSelect: () => show({ showing: "form", swapGroup }, { on: "title" }),
    },
    {
      icon: Trash2,
      label: "Delete",
      name: "delete",
      onSelect: () => setDeletion({ swapGroup, confirming: true }),
      tone: "destructive",
    },
  ];

  const rowMenuRefOf =
    ({ id }: SwapGroupView) =>
    (menu: HTMLButtonElement | null) => {
      if (menu) {
        rowMenus.current.set(id, menu);
      } else {
        rowMenus.current.delete(id);
      }
    };

  const shownTitle = titleOf(view);

  return (
    <ResponsiveSheetDialog
      desktopPlacement="drawer"
      dismissal={dismissal}
      initialFocus={title}
      onOpenChange={onOpenChange}
      open={open}
      returnFocusTo={returnFocusTo}
      sheetClose="shown"
      title={shownTitle}
    >
      <SheetDialogHeader title={shownTitle} titleRef={title} />
      {view.showing === "list" ? (
        <SwapGroupList
          newSwapGroupRef={newSwapGroup}
          onNewSwapGroup={() =>
            show({ showing: "form", swapGroup: null }, { on: "group-name" })
          }
          rowActionsOf={rowActionsOf}
          rowMenuRefOf={rowMenuRefOf}
          swapGroups={swapGroups}
        />
      ) : (
        <SwapGroupForm
          foods={foods}
          groupNameRef={groupName}
          onCancel={() =>
            show(
              LIST,
              view.swapGroup
                ? { on: "row-menu", swapGroupId: view.swapGroup.id }
                : { on: "new-swap-group" },
            )
          }
          onDismissalChange={setDismissal}
          onSaved={(swapGroupId) => show(LIST, { on: "row-menu", swapGroupId })}
          swapGroup={view.swapGroup}
          swapGroups={swapGroups}
        />
      )}
      {deletion && (
        <SwapGroupDeleteConfirmation
          onCancel={() =>
            closeConfirmation(
              deletion,
              rowMenus.current.get(deletion.swapGroup.id),
            )
          }
          onDeleted={() => closeConfirmation(deletion, title.current)}
          open={deletion.confirming}
          returnFocusTo={focusAfterDeletion}
          swapGroup={deletion.swapGroup}
        />
      )}
    </ResponsiveSheetDialog>
  );
}
