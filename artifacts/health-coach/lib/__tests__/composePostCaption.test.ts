import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { composePostCaption } from "../shareStats";

const DEFAULT_TAGLINE = "Kein Zufall. System.";
const PREFILLED_CAPTION = "Biological Score heute: 82 (Optimal) — alle 4 Säulen im Überblick.";
const FALLBACK = "Mein heutiger Fortschritt — bleib dran!";

describe("composePostCaption", () => {
  it("prepends a customised tagline before the prefilled caption", () => {
    const caption = composePostCaption({
      taglineInput: "Meine eigene Zeile",
      defaultTagline: DEFAULT_TAGLINE,
      prefilledCaption: PREFILLED_CAPTION,
      usePrefill: true,
    });
    assert.equal(caption, `Meine eigene Zeile — ${PREFILLED_CAPTION}`);
  });

  it("uses the customised tagline as the caption when no prefilled caption exists", () => {
    const caption = composePostCaption({
      taglineInput: "Meine eigene Zeile",
      defaultTagline: DEFAULT_TAGLINE,
      prefilledCaption: undefined,
      usePrefill: true,
    });
    assert.equal(caption, "Meine eigene Zeile");
  });

  it("trims whitespace around a customised tagline before comparing and composing", () => {
    const caption = composePostCaption({
      taglineInput: "  Meine eigene Zeile  ",
      defaultTagline: DEFAULT_TAGLINE,
      prefilledCaption: PREFILLED_CAPTION,
      usePrefill: true,
    });
    assert.equal(caption, `Meine eigene Zeile — ${PREFILLED_CAPTION}`);
  });

  it("keeps the prefilled caption when the tagline is unchanged", () => {
    const caption = composePostCaption({
      taglineInput: DEFAULT_TAGLINE,
      defaultTagline: DEFAULT_TAGLINE,
      prefilledCaption: PREFILLED_CAPTION,
      usePrefill: true,
    });
    assert.equal(caption, PREFILLED_CAPTION);
  });

  it("treats a tagline that only differs by surrounding whitespace as unchanged", () => {
    const caption = composePostCaption({
      taglineInput: `  ${DEFAULT_TAGLINE}  `,
      defaultTagline: DEFAULT_TAGLINE,
      prefilledCaption: PREFILLED_CAPTION,
      usePrefill: true,
    });
    assert.equal(caption, PREFILLED_CAPTION);
  });

  it("treats an empty tagline as unchanged (falls back to the card default)", () => {
    const caption = composePostCaption({
      taglineInput: "",
      defaultTagline: DEFAULT_TAGLINE,
      prefilledCaption: PREFILLED_CAPTION,
      usePrefill: true,
    });
    assert.equal(caption, PREFILLED_CAPTION);
  });

  it("treats a whitespace-only tagline as unchanged", () => {
    const caption = composePostCaption({
      taglineInput: "   \n\t ",
      defaultTagline: DEFAULT_TAGLINE,
      prefilledCaption: undefined,
      usePrefill: true,
    });
    assert.equal(caption, FALLBACK);
  });

  it("returns the generic fallback when unchanged and no prefilled caption exists", () => {
    const caption = composePostCaption({
      taglineInput: DEFAULT_TAGLINE,
      defaultTagline: DEFAULT_TAGLINE,
      prefilledCaption: undefined,
      usePrefill: true,
    });
    assert.equal(caption, FALLBACK);
  });

  it("ignores the tagline entirely when usePrefill is false", () => {
    const caption = composePostCaption({
      taglineInput: "Meine eigene Zeile",
      defaultTagline: DEFAULT_TAGLINE,
      prefilledCaption: PREFILLED_CAPTION,
      usePrefill: false,
    });
    assert.equal(caption, FALLBACK);
  });

  it("ignores a typed tagline when there is no story card (no default tagline)", () => {
    const caption = composePostCaption({
      taglineInput: "Meine eigene Zeile",
      defaultTagline: undefined,
      prefilledCaption: PREFILLED_CAPTION,
      usePrefill: true,
    });
    assert.equal(caption, PREFILLED_CAPTION);
  });

  it("treats an empty-string prefilled caption as absent", () => {
    const caption = composePostCaption({
      taglineInput: "Meine eigene Zeile",
      defaultTagline: DEFAULT_TAGLINE,
      prefilledCaption: "",
      usePrefill: true,
    });
    assert.equal(caption, "Meine eigene Zeile");
  });
});
