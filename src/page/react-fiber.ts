/** The identifier WhatsApp gives to a message. */
export interface MessageKey {
  id: string;
  fromMe: boolean;
  toString(): string;
}

interface Fiber {
  return: Fiber | null;
  memoizedProps: Record<string, unknown> | null;
}

/** How many components to visit before giving up on finding a message. */
const MAX_DEPTH = 80;

/**
 * Tells message identifiers apart from any other value a component may receive.
 *
 * @param {unknown} value The value to check.
 *
 * @returns {boolean} Whether the value identifies a message.
 */
function isMessageKey(value: unknown): value is MessageKey {
  const key = value as MessageKey | null | undefined;

  return typeof key?.id === 'string' && typeof key.fromMe === 'boolean';
}

/**
 * Finds which message an element of the page belongs to.
 *
 * WhatsApp does not write message identifiers in its markup, but the React components that draw a message
 * receive it in their properties. This walks from the element up through those components until one has it.
 *
 * @param {Element} element The element to look from.
 *
 * @returns {MessageKey | null} The identifier of the message, or null if the element is not part of one.
 */
export function findMessageKey(element: Element): MessageKey | null {
  const property = Object.keys(element).find((name) =>
    name.startsWith('__reactFiber$'),
  );
  if (!property) return null;

  let fiber = (element as unknown as Record<string, Fiber | null>)[property];

  for (let depth = 0; fiber && depth < MAX_DEPTH; depth++) {
    const props = fiber.memoizedProps,
      message = props?.msg as { id?: unknown } | undefined;

    if (isMessageKey(props?.msgKey)) return props.msgKey;
    if (isMessageKey(message?.id)) return message.id;

    fiber = fiber.return;
  }

  return null;
}
