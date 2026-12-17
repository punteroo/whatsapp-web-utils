import { useState } from 'react';
import { createRoot } from 'react-dom/client';

interface Key {
  id: string;
  fromMe: boolean;
  toString(): string;
}

interface Message {
  key: Key;
  type: string;
  isViewOnce?: boolean;
  mediaObject: { filehash: string; mediaBlob?: { forceToBlob(): Blob } };
  downloadMedia(): Promise<void>;
}

declare global {
  interface Window {
    /** Adds a new voice message to the chat. */
    receive(id: string): void;

    /** Takes a message out of the chat. */
    remove(id: string): void;
  }
}

/** Audios kept in the cache of WhatsApp, filled when a message is downloaded. */
const cache = new Map<string, Blob>();

/**
 * Creates a message like the ones WhatsApp keeps in memory.
 *
 * @param {string} id The identifier of the message.
 * @param {Partial<Message> & { fromMe?: boolean; fails?: boolean }} options What makes the message different.
 *
 * @returns {Message} The new message.
 */
function createMessage(
  id: string,
  options: Partial<Message> & { fromMe?: boolean; fails?: boolean } = {},
): Message {
  const { fromMe = false, fails = false, ...rest } = options;

  return {
    key: { id, fromMe, toString: () => `${fromMe}_1234@c.us_${id}` },
    type: 'ptt',
    mediaObject: { filehash: `hash-${id}` },
    downloadMedia: async () => {
      if (!fails)
        cache.set(
          `hash-${id}`,
          new Blob([`audio of ${id}`], { type: 'audio/ogg; codecs=opus' }),
        );
    },
    ...rest,
  };
}

const initial = [
    createMessage('NOTE'),
    createMessage('MINE', { fromMe: true }),
    createMessage('ONCE', { isViewOnce: true }),
    createMessage('VIDEO', { type: 'video' }),
    createMessage('BROKEN', { fails: true }),
  ],
  messages = new Map(initial.map((m) => [m.key.toString(), m]));

/** Stands in for the module loader of WhatsApp, which returns nothing for modules that are not loaded. */
const modules: Record<string, unknown> = {
  WAWebMsgCollection: { MsgCollection: messages },
  WAWebMediaInMemoryBlobCache: { InMemoryMediaBlobCache: cache },
};

Object.assign(window, { require: (name: string) => modules[name] ?? null });

/** Draws the player, which only receives the identifier of the message. */
function Player({ msgKey }: { msgKey: Key }) {
  return (
    <div data-testid="ptt_audio_body" style={{ display: 'flex', width: 260 }}>
      <button>Play</button>
      <div role="slider" data-for={msgKey.id} style={{ flex: 1 }} />
    </div>
  );
}

/** Draws a row with its bubble, with the side of the chat decided by a horizontal container. */
function Row({ msgKey }: { msgKey: Key }) {
  return (
    <div className="row" style={{ padding: '2px 60px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: msgKey.fromMe ? 'flex-end' : 'flex-start',
        }}
      >
        <div
          className="bubble"
          style={{
            background: msgKey.fromMe ? '#d9fdd3' : '#fff',
            borderRadius: 8,
            padding: 8,
          }}
        >
          <Player msgKey={msgKey} />
        </div>
      </div>
    </div>
  );
}

function Chat() {
  const [list, setList] = useState(initial);

  // Let the test change the chat the way WhatsApp does.
  Object.assign(window, {
    receive: (id: string) => {
      const message = createMessage(id);
      messages.set(message.key.toString(), message);
      setList((current) => [message, ...current]);
    },
    remove: (id: string) =>
      setList((current) => current.filter((m) => m.key.id !== id)),
  });

  return (
    <div id="main" onDoubleClick={() => (document.title = 'replying')}>
      {list.map((m) => (
        <Row key={m.key.id} msgKey={m.key} />
      ))}
    </div>
  );
}

createRoot(document.getElementById('app')!).render(<Chat />);
