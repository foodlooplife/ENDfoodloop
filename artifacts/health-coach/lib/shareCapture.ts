import * as Clipboard from "expo-clipboard";
import * as Sharing from "expo-sharing";
import type React from "react";
import { Platform, Share } from "react-native";
import type { View } from "react-native";
import { captureRef } from "react-native-view-shot";

/**
 * Single source of truth for the capture-&-share pipeline used by
 * ShareSheetModal, Wrapped and the Connect post composer:
 *
 *   1. On native, snapshot the referenced view as a PNG (react-native-view-shot)
 *      and hand it to the system share sheet (expo-sharing) if available.
 *   2. On web, snapshot the capture host as a PNG too (view-shot's web
 *      implementation renders the DOM node via html2canvas). If the browser
 *      supports sharing files (Web Share API level 2), open the native share
 *      sheet with the image; otherwise trigger a PNG download.
 *   3. If image generation is impossible or fails, fall back to a plain-text
 *      share via the React Native Share API.
 *   4. On web, `Share.share` rejects immediately when `navigator.share` is
 *      missing (desktop browsers) — in that case the fallback text is copied
 *      to the clipboard instead, and `"copied"` is returned so callers can
 *      show an "In Zwischenablage kopiert" toast.
 *
 * Any change to the share flow (image format, watermark, error handling, …)
 * lives here — not in the individual screens. Native errors (including user
 * cancellation) are rethrown so each caller can keep its own toast UX.
 */
export type ShareOutcome = "shared" | "copied";

export async function captureAndShare(
  ref: React.RefObject<View | null>,
  opts: { title?: string; fallbackText: string },
): Promise<ShareOutcome> {
  if (Platform.OS !== "web" && ref.current) {
    const uri = await captureRef(ref, { format: "png", quality: 1 });
    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      await Sharing.shareAsync(uri, {
        mimeType: "image/png",
        dialogTitle: opts.title,
        UTI: "public.png",
      });
      return "shared";
    }
  }

  if (Platform.OS === "web" && ref.current) {
    const shared = await shareImageOnWeb(ref, opts.title);
    if (shared) return "shared";
  }

  try {
    await Share.share(
      opts.title
        ? { message: opts.fallbackText, title: opts.title }
        : { message: opts.fallbackText },
    );
    return "shared";
  } catch (err) {
    // Desktop web: no `navigator.share` → Share.share rejects immediately.
    // Copy the share text to the clipboard so the content still reaches the user.
    if (Platform.OS === "web") {
      await Clipboard.setStringAsync(opts.fallbackText);
      return "copied";
    }
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Web image path
// ---------------------------------------------------------------------------

/**
 * Capture the card as a PNG in the browser and either hand it to the Web
 * Share API (when file sharing is supported, e.g. mobile Safari/Chrome) or
 * trigger a download. Returns false when image generation fails so the
 * caller can fall back to the text share. A user cancelling the web share
 * sheet (AbortError) is rethrown so callers keep their cancel UX.
 */
async function shareImageOnWeb(
  ref: React.RefObject<View | null>,
  title: string | undefined,
): Promise<boolean> {
  if (typeof document === "undefined") return false;

  let blob: Blob | null = null;
  try {
    const dataUri = await captureRef(ref, {
      format: "png",
      quality: 1,
      result: "data-uri",
    });
    blob = dataUriToBlob(dataUri);
  } catch {
    return false;
  }
  if (!blob) return false;

  const fileName = `${slugifyTitle(title ?? "foodloop")}.png`;

  if (typeof navigator !== "undefined" && navigator.share && navigator.canShare) {
    const file = new File([blob], fileName, { type: "image/png" });
    let canShareFile = false;
    try {
      canShareFile = navigator.canShare({ files: [file] });
    } catch {
      canShareFile = false;
    }
    if (canShareFile) {
      try {
        await navigator.share(title ? { files: [file], title } : { files: [file] });
        return true;
      } catch (err) {
        // User cancelled → rethrow (callers own the cancel UX).
        if (err instanceof Error && err.name === "AbortError") throw err;
        // Anything else: fall through to the download path below.
      }
    }
  }

  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}

function dataUriToBlob(dataUri: string): Blob | null {
  const match = /^data:(image\/\w+);base64,(.*)$/.exec(dataUri);
  if (!match) return null;
  try {
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: match[1] });
  } catch {
    return null;
  }
}

function slugifyTitle(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[äöüß]/g, (c) => ({ ä: "ae", ö: "oe", ü: "ue", ß: "ss" })[c] ?? c)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "foodloop";
}
