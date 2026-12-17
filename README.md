# WhatsApp Web Utils

A browser extension that adds utilities to WhatsApp Web. It works on Brave, Chrome and other Chromium browsers from version 120.

## Voice message summaries

Every voice note and audio file in a chat gets a **Summarize** button below it. Pressing it shows a short summary, the main points (dates, requests, amounts) and the full transcript. Audio leaves your computer only when you press the button.

Messages that can be played once are skipped.

## Install

```bash
yarn install && yarn build
```

1. Open `brave://extensions` and turn on **Developer mode**.
2. Press **Load unpacked** and select the `dist` folder.
3. Press the extension icon to open the settings, choose a service and paste its API key.
4. Reload WhatsApp Web.

## Services

| Service                                                 | Cost                                         | Limits                                                                                                      | What happens to the audio                                                                                                                                                        |
| ------------------------------------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Groq](https://console.groq.com/keys) (default)         | Free                                         | [100 requests and 2 hours of audio per day, 30 minutes per hour](https://console.groq.com/docs/rate-limits) | [Not kept by default](https://console.groq.com/docs/your-data). It may be logged for up to 30 days to investigate failures or abuse, which can be turned off in the Groq console |
| [Gemini](https://aistudio.google.com/apikey), free tier | Free                                         | [Shown in AI Studio](https://ai.google.dev/gemini-api/docs/rate-limits)                                     | [Used to improve Google products](https://ai.google.dev/gemini-api/docs/pricing)                                                                                                 |
| Gemini, key with billing                                | Roughly $0.01 per minute of audio (estimate) | Higher                                                                                                      | Not used to improve Google products                                                                                                                                              |

A Google AI Pro subscription does not raise the limits of the Gemini API, but it includes [$10 of API credits per month](https://ai.google.dev/gemini-api/docs/google-ai-plans) that pay for a key with billing. They have to be claimed in AI Studio, and a new prepaid billing account needs a $5 deposit first.

## Privacy

- API keys are stored unencrypted in the browser profile. WhatsApp Web and the scripts that run inside of it cannot read them.
- The last 200 summaries and transcripts are stored in the same place, so a message is only sent once. They can be deleted from the settings.
- The people who send you voice messages do not know that a service processes them.

## Development

| Command       | What it does                                                                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `yarn dev`    | Rebuilds on every change. Reload the extension afterwards                                                                                                     |
| `yarn test`   | Builds the extension and tests it in a headless Brave, against fake versions of WhatsApp and the services. Set `BROWSER_PATH` to use another Chromium browser |
| `yarn verify` | Checks formatting, lint and types, then runs the tests                                                                                                        |

The extension runs in three places:

```mermaid
flowchart LR
  page["src/page<br/>inside of WhatsApp"] -- "labels voice messages, hands over audio" --> content["src/content<br/>buttons and cards"]
  content -- "audio" --> background["src/background<br/>keys, services, saved summaries"]
  background --> api["Groq or Gemini"]
```

To add a utility, implement `IFeature` in a new folder of `src/content/features` and register it in `src/content/index.ts`. To add a service, implement `ISummaryProvider` in `src/background/providers`.

### When WhatsApp changes

WhatsApp Web has no public API for this, so `src/page` reads its internal modules and may stop working after one of their updates. Everything that depends on WhatsApp internals is in that folder:

- `react-fiber.ts` finds which message an audio player belongs to.
- `whatsapp-client.ts` obtains the audio through the `WAWebMsgCollection` and `WAWebMediaInMemoryBlobCache` modules.
