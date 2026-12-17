/**
 * Runs a task once now and again after the page changes, at most once per interval.
 *
 * @param {() => void} task The work to repeat.
 * @param {Array<string>} attributes The attributes that count as a change, besides added and removed elements.
 * @param {number} [intervalMs=200] Optional. The minimum time between two runs.
 */
export function watchDom(
  task: () => void,
  attributes: Array<string>,
  intervalMs: number = 200,
): void {
  let scheduled = false;

  const schedule = (): void => {
    if (scheduled) return;
    scheduled = true;

    setTimeout(() => {
      scheduled = false;
      task();
    }, intervalMs);
  };

  new MutationObserver(schedule).observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributeFilter: attributes,
  });

  task();
}
