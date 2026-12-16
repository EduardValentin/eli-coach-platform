export const PRINT_DIALOG_OUTCOMES = ['opens', 'does-not-open'] as const;
export type PrintDialogOutcome = (typeof PRINT_DIALOG_OUTCOMES)[number];
