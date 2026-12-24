/**
 * Released desktop versions kept for the admin (server: docs/api/release-archive.md).
 * Browser-safe: uses the signed-in session helpers in `lib/api`.
 */
import { apiBase, authedRequest } from "@/lib/api";

export type ArchivedRelease = {
  version: string;
  title: string;
  released_at: string;
  archived_at: string;
  file_count: number;
  byte_count: number;
  /** Relative to the API's origin. They open without a session and expire within hours. */
  view_url: string;
  cover_url: string;
};

export function listArchivedReleases(token: string): Promise<ArchivedRelease[]> {
  return authedRequest<ArchivedRelease[]>(token, "/admin/releases").then((list) => (Array.isArray(list) ? list : []));
}

/** The address of an archived page or picture, or "" for anything that is not one. */
export function archiveLink(path: string): string {
  return /^\/v1\/releases\/view\/[\w-]{43}\/[\w./-]+$/.test(path) && !path.includes("..") ? new URL(path, apiBase()).href : "";
}

/** "12 MB"; at least 1. */
export function archiveSize(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / 1_048_576))} MB`;
}
