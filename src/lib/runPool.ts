/** Runs tasks a few at a time; the first failure stops new ones from starting and is thrown. */
export async function runPool(tasks: (() => Promise<void>)[], limit = 8): Promise<void> {
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (next < tasks.length && !failed) {
      try {
        await tasks[next++]();
      } catch (e) {
        failed = true;
        throw e;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
}
