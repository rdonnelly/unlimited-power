// Clears the native grabber above the search field.
const MIN_PADDING = 24;

// iOS 26's floating sheet places its grabber tight to the top edge, so the
// search field can sit as close as Apple Maps', matching the horizontal inset.
const FLOATING_PADDING = 16;

// Vertical padding for the search header, which alone sets the sheet's peek
// height. Where the bottom safe-area inset falls depends on the platform:
// - iOS 26+: the peek sheet floats above the home indicator, so no inset.
// - Earlier iOS: the sheet reaches the screen edge; the header must clear it.
// - Android: TrueSheet adds the inset below the header itself.
export function getSheetHeaderPadding(
  os: string,
  version: string | number,
  insetBottom: number,
) {
  if (os === 'ios') {
    if (Number.parseInt(String(version), 10) >= 26) {
      return { paddingTop: FLOATING_PADDING, paddingBottom: FLOATING_PADDING };
    }
    return {
      paddingTop: MIN_PADDING,
      paddingBottom: Math.max(MIN_PADDING, insetBottom),
    };
  }
  const padding = Math.max(MIN_PADDING, insetBottom);
  return { paddingTop: padding, paddingBottom: padding - insetBottom };
}
