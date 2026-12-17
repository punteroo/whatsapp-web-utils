/** The audio of a voice message, ready to travel between extension contexts. */
export interface AudioPayload {
  /** The audio file contents, encoded as base64. */
  base64: string;

  /** The MIME type of the audio, without codec parameters. */
  mimeType: string;
}

/** The outcome of listening to a voice message. */
export interface VoiceSummary {
  /** What the message says, in a few sentences. Empty if it could not be written. */
  summary: string;

  /** Requests, dates, amounts and other facts worth keeping at hand. */
  points: Array<string>;

  /** Everything that was said, word by word. */
  transcript: string;

  /** Optional. Explains why the result is incomplete. */
  notice?: string;
}

export type ErrorCode =
  | 'missing-key'
  | 'invalid-key'
  | 'quota'
  | 'too-large'
  | 'network'
  | 'provider';

/** A failure that is safe to show to the user. */
export interface FailureInfo {
  code: ErrorCode;
  message: string;
}
