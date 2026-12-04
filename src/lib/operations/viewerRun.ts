export type OperationRunView = {
	at: string | null;
	ok: boolean | null;
	error: string | null;
	processed: number | null;
};

/**
 * The content-operations heartbeat is one row for every account.
 * Its error text can name another account's failure, so a signed-in response omits it.
 * Timing and the ok flag stay. The stored row is not changed.
 */
export function operationRunForViewer(run: OperationRunView | null): OperationRunView | null {
	if (!run) return null;
	return { at: run.at, ok: run.ok, error: null, processed: run.processed };
}
