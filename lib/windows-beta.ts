/**
 * The Toone for Windows public beta installer, in one place: /windows shows
 * the button, the file name, the version and the checksum from here.
 *
 * The installer is the GitHub Release asset on io-hexagonal/Toone. A new beta
 * build changes all four values together. `sha256` stays "TBD" until the
 * release is published; fill it with the asset's SHA-256 before the page
 * goes live.
 */
export const WINDOWS_BETA = {
  version: "1.0.90 beta 2",
  fileName: "Toone_1.0.90_x64-setup.exe",
  downloadUrl:
    "https://github.com/io-hexagonal/Toone/releases/download/windows-v1.0.90-beta.2/Toone_1.0.90_x64-setup.exe",
  sha256: "005309a589213b8cfe8dbe117ea73aca3d04cbd65334d00409e764ee9da44e10",
} as const;

/** The page every "Also on Windows" link points to. */
export const WINDOWS_PATH = "/windows";

/**
 * True for a Windows user agent. Only used to highlight the Windows link,
 * never to hide the Mac one.
 */
export function isWindowsUserAgent(userAgent: string): boolean {
  return /\bWindows NT\b/i.test(userAgent);
}
