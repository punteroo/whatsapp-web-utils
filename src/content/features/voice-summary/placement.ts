import {
  DIRECTION_ATTRIBUTE,
  PLAYER_ATTRIBUTE,
} from '../../../shared/page-protocol';

/**
 * Checks whether an element paints its own background.
 *
 * @param {Element} element The element to check.
 *
 * @returns {boolean} Whether the background is visible.
 */
function hasBackground(element: Element): boolean {
  const color = getComputedStyle(element).backgroundColor;

  return color !== 'transparent' && !/,\s*0\)$/.test(color);
}

/**
 * Checks whether the children of an element are laid out from top to bottom.
 *
 * @param {Element} element The element to check.
 *
 * @returns {boolean} Whether a new child would land below the existing ones.
 */
function stacksVertically(element: Element): boolean {
  const { display, flexDirection } = getComputedStyle(element);

  return (
    ['block', 'flow-root', 'list-item'].includes(display) ||
    (display.includes('flex') && flexDirection === 'column')
  );
}

/**
 * Finds the bubble of a voice message, which is the closest painted element around the player.
 *
 * @param {Element} row The row of the message.
 *
 * @returns {Element} The bubble, or the player if no bubble was found.
 */
export function findBubble(row: Element): Element {
  const player = row.querySelector(`[${PLAYER_ATTRIBUTE}]`) ?? row;

  // Skip the player itself, as its controls may be painted too.
  for (
    let element = player.parentElement;
    element && row.contains(element);
    element = element.parentElement
  )
    if (hasBackground(element)) return element;

  return player;
}

/**
 * Adds an element below the bubble of a voice message, aligned to it.
 *
 * @param {HTMLElement} element The element to add.
 * @param {Element} row The row of the message.
 */
export function placeBelowBubble(element: HTMLElement, row: Element): void {
  const bubble = findBubble(row);

  // Climb until there is a container where the element lands below instead of beside.
  let sibling = bubble;
  while (
    sibling !== row &&
    sibling.parentElement &&
    !stacksVertically(sibling.parentElement)
  )
    sibling = sibling.parentElement;

  if (sibling === row) row.append(element);
  else sibling.after(element);

  // Line up with the side of the chat the bubble is on.
  const outer = element.getBoundingClientRect(),
    inner = bubble.getBoundingClientRect(),
    isOutgoing = row.getAttribute(DIRECTION_ATTRIBUTE) === 'outgoing';

  element.style.justifyContent = isOutgoing ? 'flex-end' : 'flex-start';

  if (isOutgoing)
    element.style.paddingRight = `${Math.max(0, outer.right - inner.right)}px`;
  else element.style.paddingLeft = `${Math.max(0, inner.left - outer.left)}px`;
}
