import {
  ResponsiveSheetDialog,
  SheetDialogHeader,
} from "~/shared/design-system/layout";
import { useIsMobileViewport } from "~/shared/design-system/lib";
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

import {
  SwapGroupDeleteDialog,
  SwapGroupDeleteFooter,
} from "./swap-group-delete-confirmation";
import { SwapGroupForm } from "./swap-group-form";
import { SwapGroupList } from "./swap-group-list";
import { useSwapGroupDeletionConfirmation } from "./use-swap-group-deletion-confirmation";

type Dismissal = NonNullable<
  ComponentProps<typeof ResponsiveSheetDialog>["dismissal"]
>;

type View =
  { showing: "list" } | { showing: "form"; swapGroup: SwapGroupView | null };

type FocusTarget =
  | { on: "title" }
  | { on: "group-name" }
  | { on: "new-swap-group" }
  | { on: "cancel-deletion" }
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
  const cancelDeletion = useRef<HTMLButtonElement>(null);
  const focusAfterDialog = useRef<HTMLElement>(null);
  const isPhone = useIsMobileViewport();
  const [view, setView] = useState<View>(LIST);
  const [dismissal, setDismissal] = useState<Dismissal>("allowed");
  const [shownOpen, setShownOpen] = useState(open);

  // On a phone the question is a dialog, which moves focus itself.
  const focusAfterQuestion = (focus: FocusTarget) => {
    if (!isPhone) focusAfterChange.current = focus;
  };

  const {
    ask: askToDelete,
    asked: askedDeletion,
    confirmation,
    forget: forgetDeletion,
  } = useSwapGroupDeletionConfirmation({
    onCancelled: ({ id }) => {
      focusAfterDialog.current = rowMenus.current.get(id) ?? title.current;
      focusAfterQuestion({ on: "row-menu", swapGroupId: id });
    },
    onDeleted: () => {
      focusAfterDialog.current = title.current;
      focusAfterQuestion({ on: "title" });
    },
  });
  const askedInDrawer =
    !isPhone && confirmation?.confirming ? confirmation : null;

  if (shownOpen !== open) {
    setShownOpen(open);
    if (open) {
      setView(LIST);
      forgetDeletion();
    }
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
        case "cancel-deletion":
          return cancelDeletion.current;
        case "row-menu":
          return rowMenus.current.get(target.swapGroupId);
      }
    };
    (elementAt() ?? title.current)?.focus();
  }, [view, askedDeletion]);

  const show = (next: View, focus: FocusTarget) => {
    focusAfterChange.current = focus;
    forgetDeletion();
    setView(next);
  };

  const rowActionsOf = (swapGroup: SwapGroupView): RowMenuAction[] => [
    {
      disabled: confirmation?.deleting,
      icon: Pencil,
      label: "Edit",
      name: "edit",
      onSelect: () => show({ showing: "form", swapGroup }, { on: "title" }),
    },
    {
      disabled: confirmation?.deleting,
      icon: Trash2,
      label: "Delete",
      name: "delete",
      onSelect: () => {
        focusAfterQuestion({ on: "cancel-deletion" });
        askToDelete(swapGroup);
      },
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
      dismissal={confirmation?.deleting ? "locked" : dismissal}
      initialFocus={title}
      onEscapeKeyDown={(event) => {
        if (!askedInDrawer) return;

        event.preventDefault();
        askedInDrawer.onCancel();
      }}
      onOpenChange={onOpenChange}
      open={open}
      returnFocusTo={returnFocusTo}
      sheetClose="shown"
      title={shownTitle}
    >
      <SheetDialogHeader title={shownTitle} titleRef={title} />
      {view.showing === "list" ? (
        <SwapGroupList
          confirmation={
            askedInDrawer && (
              <SwapGroupDeleteFooter
                cancelRef={cancelDeletion}
                confirmation={askedInDrawer}
              />
            )
          }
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
      {isPhone && confirmation && (
        <SwapGroupDeleteDialog
          confirmation={confirmation}
          returnFocusTo={focusAfterDialog}
        />
      )}
    </ResponsiveSheetDialog>
  );
}
