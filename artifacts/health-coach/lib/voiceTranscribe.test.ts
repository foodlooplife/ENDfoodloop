/**
 * Unit tests for the voice transcription pipeline that backs VoiceCaptureBar.
 *
 * Locks in the guarantee that a dropped network connection (or any failed
 * transcription request) ALWAYS surfaces a visible error instead of silently
 * failing. Covers:
 *   1. Error paths with a mocked fetch — 503 (unavailable), non-ok HTTP, and a
 *      thrown fetch (dropped connection) — each produces the expected outcome.
 *   2. The partial-transcript guard ("Zu kurz — bitte deutlicher sprechen")
 *      firing when the word count is below the minimum.
 *   3. Cancel during recording calling cancelRecording WITHOUT forwarding any
 *      transcript.
 *
 * Run with: pnpm --filter @workspace/health-coach run test
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  MIN_WORD_COUNT,
  VOICE_ERROR_NO_TEXT,
  VOICE_ERROR_PROCESS,
  VOICE_ERROR_TOO_SHORT,
  VOICE_HINT_PERMISSION,
  VOICE_HINT_SERVER,
  VOICE_HINT_WEB,
  buildTranscribeUrl,
  resolveVoiceCapture,
  transcribeAudio,
  voiceDisabledHint,
  type TranscribeOutcome,
} from "./voiceTranscribe.js";

const URL = "/api/coach/transcribe";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** A fetch stub that returns a fixed response. */
function fetchReturning(res: Response): typeof fetch {
  return (async () => res) as unknown as typeof fetch;
}

/** A fetch stub that rejects, simulating a dropped network connection. */
function fetchThrowing(err: unknown): typeof fetch {
  return (async () => {
    throw err;
  }) as unknown as typeof fetch;
}

describe("buildTranscribeUrl", () => {
  test("uses the absolute domain URL when a domain is set", () => {
    assert.equal(
      buildTranscribeUrl("example.repl.co"),
      "https://example.repl.co/api/coach/transcribe",
    );
  });

  test("falls back to a relative URL when no domain is set", () => {
    assert.equal(buildTranscribeUrl(""), "/api/coach/transcribe");
  });
});

describe("transcribeAudio — failure paths surface an error", () => {
  test("503 maps to the unavailable outcome (feature not configured)", async () => {
    const out = await transcribeAudio(
      fetchReturning(new Response(null, { status: 503 })),
      URL,
      new FormData(),
    );
    assert.deepEqual(out, { kind: "unavailable" });
  });

  test("a non-ok HTTP status surfaces a processing error", async () => {
    for (const status of [400, 401, 429, 500, 502]) {
      const out = await transcribeAudio(
        fetchReturning(new Response(null, { status })),
        URL,
        new FormData(),
      );
      assert.deepEqual(
        out,
        { kind: "error", message: VOICE_ERROR_PROCESS },
        `status ${status} should surface an error`,
      );
    }
  });

  test("a thrown fetch (dropped connection) surfaces a processing error, not a silent failure", async () => {
    const out = await transcribeAudio(
      fetchThrowing(new TypeError("Network request failed")),
      URL,
      new FormData(),
    );
    assert.deepEqual(out, { kind: "error", message: VOICE_ERROR_PROCESS });
  });

  test("a rejected promise from fetch is also caught and surfaced", async () => {
    const out = await transcribeAudio(
      (() => Promise.reject(new Error("ECONNRESET"))) as unknown as typeof fetch,
      URL,
      new FormData(),
    );
    assert.deepEqual(out, { kind: "error", message: VOICE_ERROR_PROCESS });
  });

  test("ok response without a transcript surfaces a no-text error", async () => {
    const out = await transcribeAudio(
      fetchReturning(jsonResponse({})),
      URL,
      new FormData(),
    );
    assert.deepEqual(out, { kind: "error", message: VOICE_ERROR_NO_TEXT });
  });

  test("ok response with an empty transcript surfaces a no-text error", async () => {
    const out = await transcribeAudio(
      fetchReturning(jsonResponse({ transcript: "" })),
      URL,
      new FormData(),
    );
    assert.deepEqual(out, { kind: "error", message: VOICE_ERROR_NO_TEXT });
  });
});

describe("transcribeAudio — partial-transcript guard", () => {
  test("a single-word transcript (below MIN_WORD_COUNT) is rejected as too short", async () => {
    assert.equal(MIN_WORD_COUNT, 2);
    const out = await transcribeAudio(
      fetchReturning(jsonResponse({ transcript: "Schlafqualität" })),
      URL,
      new FormData(),
    );
    assert.deepEqual(out, { kind: "error", message: VOICE_ERROR_TOO_SHORT });
  });

  test("a very short two-token transcript (below MIN_CHAR_COUNT) is rejected as too short", async () => {
    const out = await transcribeAudio(
      fetchReturning(jsonResponse({ transcript: "ja ok" })),
      URL,
      new FormData(),
    );
    assert.deepEqual(out, { kind: "error", message: VOICE_ERROR_TOO_SHORT });
  });

  test("whitespace-only transcript is treated as too short", async () => {
    const out = await transcribeAudio(
      fetchReturning(jsonResponse({ transcript: "     " })),
      URL,
      new FormData(),
    );
    assert.equal(out.kind, "error");
  });

  test("a valid multi-word transcript is forwarded, trimmed", async () => {
    const out = await transcribeAudio(
      fetchReturning(jsonResponse({ transcript: "  Wie ist mein Schlaf heute  " })),
      URL,
      new FormData(),
    );
    assert.deepEqual(out, { kind: "transcript", text: "Wie ist mein Schlaf heute" });
  });
});

describe("voiceDisabledHint — every non-recordable state has a friendly reason", () => {
  test("web maps to the on-device availability hint", () => {
    assert.equal(voiceDisabledHint("web"), VOICE_HINT_WEB);
  });

  test("permission maps to the settings hint", () => {
    assert.equal(voiceDisabledHint("permission"), VOICE_HINT_PERMISSION);
  });

  test("server maps to the not-available hint", () => {
    assert.equal(voiceDisabledHint("server"), VOICE_HINT_SERVER);
  });

  test("each hint is non-empty so the mic is never silently disabled", () => {
    for (const reason of ["web", "permission", "server"] as const) {
      assert.ok(voiceDisabledHint(reason).trim().length > 0, `${reason} hint must be non-empty`);
    }
  });
});

describe("resolveVoiceCapture — cancel never forwards a transcript", () => {
  test("cancel calls cancelRecording, never stop or transcribe, and returns null", async () => {
    let cancelCalls = 0;
    let stopCalls = 0;
    let transcribeCalls = 0;

    const out = await resolveVoiceCapture({
      action: "cancel",
      cancelRecording: async () => {
        cancelCalls++;
      },
      stopRecording: async () => {
        stopCalls++;
        return { uri: "file://voice.m4a", durationMs: 1000 };
      },
      transcribe: async () => {
        transcribeCalls++;
        return { kind: "transcript", text: "should not happen" } as TranscribeOutcome;
      },
    });

    assert.equal(out, null, "cancel must resolve to null (no outcome)");
    assert.equal(cancelCalls, 1, "cancelRecording must be called exactly once");
    assert.equal(stopCalls, 0, "stopRecording must not be called on cancel");
    assert.equal(transcribeCalls, 0, "transcribe must not be called on cancel");
  });

  test("stop with no recording result returns null without transcribing", async () => {
    let transcribeCalls = 0;
    const out = await resolveVoiceCapture({
      action: "stop",
      cancelRecording: async () => {},
      stopRecording: async () => null,
      transcribe: async () => {
        transcribeCalls++;
        return { kind: "transcript", text: "x" } as TranscribeOutcome;
      },
    });
    assert.equal(out, null);
    assert.equal(transcribeCalls, 0);
  });

  test("stop with a recording result runs the transcription pipeline", async () => {
    let seenUri: string | null = null;
    const out = await resolveVoiceCapture({
      action: "stop",
      cancelRecording: async () => {},
      stopRecording: async () => ({ uri: "file://voice.m4a", durationMs: 2000 }),
      transcribe: async (uri) => {
        seenUri = uri;
        return { kind: "transcript", text: "Mein Schlaf war gut" };
      },
    });
    assert.equal(seenUri, "file://voice.m4a");
    assert.deepEqual(out, { kind: "transcript", text: "Mein Schlaf war gut" });
  });
});
