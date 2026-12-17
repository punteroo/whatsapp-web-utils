import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  type BrowserContext,
  chromium,
  type Locator,
  type Page,
} from 'playwright-core';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { FakeServices } from './services';

const BROWSER =
    process.env.BROWSER_PATH ??
    '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  GROQ = 'api.groq.com/openai/v1',
  GEMINI = 'generativelanguage.googleapis.com/v1beta';

const services = new FakeServices();

let browser: BrowserContext, extensionUrl: string, options: Page, chat: Page;

/**
 * Finds the card of a message.
 *
 * @param {string} id The identifier of the message.
 *
 * @returns {Locator} The row of the message, whose card is searched through.
 */
const row = (id: string): Locator =>
  chat.locator(`[data-wwu-voice-id$="_${id}"]`);

/**
 * Saves the settings from the page the user sees.
 *
 * @param {string} provider The service to select.
 * @param {string} key The API key to type.
 */
async function configure(provider: string, key: string): Promise<void> {
  await options.goto(`${extensionUrl}/options/options.html`);
  await options.selectOption('#provider', provider);
  await options.fill(`#${provider}-key`, key);
  await options.click('button[type=submit]');
  await options.waitForSelector('#status:not([data-state=busy])[data-state]');
}

beforeAll(async () => {
  const port = await services.start(),
    dist = resolve('dist');

  browser = await chromium.launchPersistentContext(
    mkdtempSync(join(tmpdir(), 'wwu-profile-')),
    {
      executablePath: BROWSER,
      headless: true,
      ignoreDefaultArgs: ['--disable-extensions'],
      args: [
        `--disable-extensions-except=${dist}`,
        `--load-extension=${dist}`,
        // Send every service to the fake ones, and nothing else outside.
        `--host-resolver-rules=MAP * 127.0.0.1:${port}`,
        '--ignore-certificate-errors',
      ],
    },
  );

  const worker =
    browser.serviceWorkers()[0] ??
    (await browser.waitForEvent('serviceworker'));

  extensionUrl = new URL(worker.url()).origin;
  if (extensionUrl === 'null')
    extensionUrl = worker.url().split('/').slice(0, 3).join('/');

  options = await browser.newPage();
  chat = await browser.newPage();

  services.replies.set(`${GROQ}/models/whisper-large-v3-turbo`, { body: {} });
  services.replies.set(`${GROQ}/models/openai/gpt-oss-120b`, { body: {} });
  services.replies.set(`${GEMINI}/models/gemini-4-hydrogen`, { body: {} });
  services.replies.set(`${GROQ}/audio/transcriptions`, {
    body: { text: ' Hola, nos vemos el martes a las 5. ' },
  });
  services.replies.set(`${GROQ}/chat/completions`, {
    body: {
      choices: [
        {
          message: {
            content: JSON.stringify({
              summary: 'Propone verse el martes.',
              points: ['Martes a las 5', '<img src=x onerror=alert(1)>'],
            }),
          },
        },
      ],
    },
  });
  services.replies.set(`${GEMINI}/interactions`, {
    body: {
      status: 'completed',
      steps: [
        { type: 'thought', content: [] },
        {
          type: 'model_output',
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                transcript: 'Hello there.',
                summary: 'A greeting.',
                points: [],
              }),
            },
          ],
        },
      ],
    },
  });
}, 60_000);

beforeEach(async () => {
  services.requests.length = 0;
  await chat.goto('https://web.whatsapp.com/');
  await row('NOTE').getByRole('button').nth(1).waitFor();
});

afterAll(async () => {
  await browser?.close();
  services.stop();
});

test('asks for a key before sending anything', async () => {
  await row('NOTE').getByRole('button', { name: 'Summarize' }).click();

  await row('NOTE').getByRole('button', { name: 'Open settings' }).waitFor();
  expect(services.requests).toHaveLength(0);
});

test('offers a summary on voice messages only', async () => {
  expect(await chat.locator('[data-wwu-voice-id]').count()).toBe(3);
  expect(await row('ONCE').count()).toBe(0);
  expect(await row('VIDEO').count()).toBe(0);
});

test('places the card below the bubble, on its side of the chat', async () => {
  for (const [id, side] of [
    ['NOTE', 'left'],
    ['MINE', 'right'],
  ] as const) {
    const bubble = await row(id).locator('.bubble').boundingBox(),
      button = await row(id)
        .getByRole('button', { name: 'Summarize' })
        .boundingBox();

    expect(button!.y).toBeGreaterThanOrEqual(bubble!.y + bubble!.height);

    if (side === 'left') expect(button!.x).toBeCloseTo(bubble!.x, 0);
    else
      expect(button!.x + button!.width).toBeCloseTo(
        bubble!.x + bubble!.width,
        0,
      );
  }
});

test('reports a rejected key in the settings', async () => {
  const model = `${GROQ}/models/whisper-large-v3-turbo`;
  services.replies.set(model, {
    status: 401,
    body: { error: { message: 'Invalid API Key' } },
  });

  await configure('groq', 'wrong');
  expect(await options.textContent('#status')).toContain('Invalid API Key');

  services.replies.set(model, { body: {} });
});

test('summarizes with Groq and remembers the result', async () => {
  await configure('groq', ' test-key ');
  expect(await options.textContent('#status')).toBe('Saved. The key works.');
  services.requests.length = 0;

  await row('NOTE').getByRole('button', { name: 'Summarize' }).click();
  await row('NOTE').getByText('Propone verse el martes.').waitFor();

  const [audio, summary] = services.requests;
  expect(audio!.headers.authorization).toBe('Bearer test-key');
  expect(audio!.body).toContain('audio of NOTE');
  expect(audio!.body).toContain('filename="audio.ogg"');
  expect(summary!.body).toContain('Hola, nos vemos el martes a las 5.');

  // Text from the model must never turn into markup.
  await row('NOTE').getByText('<img src=x onerror=alert(1)>').waitFor();

  const transcript = row('NOTE').getByText('Hola, nos vemos');
  expect(await transcript.isVisible()).toBe(false);
  await row('NOTE').getByRole('button', { name: 'Show transcript' }).click();
  expect(await transcript.isVisible()).toBe(true);

  // After a reload the summary comes from the saved ones.
  services.requests.length = 0;
  await chat.reload();
  await row('NOTE').getByText('Propone verse el martes.').waitFor();
  expect(services.requests).toHaveLength(0);
});

test('keeps the transcript when the summary fails', async () => {
  const url = `${GROQ}/chat/completions`,
    reply = services.replies.get(url)!;
  services.replies.set(url, {
    status: 429,
    body: { error: { message: 'Slow down' } },
  });

  await row('MINE').getByRole('button', { name: 'Summarize' }).click();
  await row('MINE').getByText('Transcribed, but not summarized').waitFor();
  expect(await row('MINE').getByText('Hola, nos vemos').isVisible()).toBe(true);

  services.replies.set(url, reply);
});

test('explains when WhatsApp cannot download the audio', async () => {
  await row('BROKEN').getByRole('button', { name: 'Summarize' }).click();
  await row('BROKEN').getByText('could not download this audio').waitFor();

  expect(services.requests).toHaveLength(0);
});

test('follows messages as they arrive and leave', async () => {
  await chat.evaluate(() => window.receive('NEW'));
  await row('NEW').getByRole('button', { name: 'Summarize' }).waitFor();

  await chat.evaluate(() => window.remove('NEW'));
  await row('NEW').waitFor({ state: 'detached' });
  expect(await chat.locator('[data-wwu-voice-id]').count()).toBe(3);
});

test('does not let clicks reach WhatsApp', async () => {
  await row('NOTE').getByRole('button', { name: 'Redo' }).dblclick();

  expect(await chat.title()).not.toBe('replying');
});

test('keeps the keys away from the page', async () => {
  const readable = await chat.evaluate(() => typeof window.chrome?.storage);

  expect(readable).toBe('undefined');
});

test('understands the errors of Gemini', async () => {
  await configure('gemini', 'google-key');

  const url = `${GEMINI}/interactions`,
    reply = services.replies.get(url)!;
  services.replies.set(url, {
    status: 400,
    body: [{ error: { message: 'API key not valid.' } }],
  });

  await row('MINE').getByRole('button', { name: 'Summarize' }).click();
  await row('MINE').getByText('API key not valid.').waitFor();
  await row('MINE').getByRole('button', { name: 'Open settings' }).waitFor();

  services.replies.set(url, reply);
});

test('summarizes with Gemini, even when it takes over 30 seconds', async () => {
  await configure('gemini', 'google-key');
  services.requests.length = 0;
  services.replies.get(`${GEMINI}/interactions`)!.delayMs = 40_000;

  await chat.evaluate(() => window.receive('LONG'));
  await row('LONG').getByRole('button', { name: 'Summarize' }).click();
  await row('LONG').getByText('A greeting.').waitFor({ timeout: 60_000 });

  const [request] = services.requests,
    body = JSON.parse(request!.body);

  expect(request!.headers['x-goog-api-key']).toBe('google-key');
  expect(body.store).toBe(false);
  expect(body.input[0]).toEqual({
    type: 'audio',
    data: btoa('audio of LONG'),
    mime_type: 'audio/ogg',
  });
}, 80_000);

test('deletes the saved summaries and keeps the keys', async () => {
  await options.goto(`${extensionUrl}/options/options.html`);
  await options.click('#clear');
  await options.getByText('Deleted.').waitFor();

  await chat.reload();
  await row('NOTE').getByRole('button', { name: 'Summarize' }).waitFor();

  await options.reload();
  await options.waitForFunction(
    () =>
      (document.querySelector('#gemini-key') as HTMLInputElement).value ===
      'google-key',
  );
});
