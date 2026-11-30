/** Server transcription error, mapped to an HTTP status by /api/transcribe. */
export class TranscriptionError extends Error {
  constructor(
    public code: "not_configured" | "upstream" | "bad_audio" | "quota" | "network",
    message: string,
    public status = 500,
  ) {
    super(message);
  }
}
