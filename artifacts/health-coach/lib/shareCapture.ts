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
 *   2. Otherwise fall back to a plain-text share via the React Native Share API.
 *   3. On web, `Share.share` rejects immediately when `navigator.share` is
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
