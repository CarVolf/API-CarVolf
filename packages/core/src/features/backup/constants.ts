/** httpOnly cookie holding the Google Drive OAuth state between Connect and the callback. */
export const DRIVE_STATE_COOKIE = "cv_backup_drive_state";

export const FREQUENCY_LABELS = { manual: "Manual", daily: "Daily", weekly: "Every 7 Days" } as const;

/** What the Google Drive callback reports back to Settings → Backups (?drive=…). */
export const DRIVE_RESULTS = {
  connected: { ok: true, message: "Google Drive connected. The next backup is saved there too." },
  not_set_up: { ok: false, message: "Google Drive isn't set up on this server yet. Ask CarVolf support." },
  expired: { ok: false, message: "That Google sign-in expired. Click Connect Google Drive again." },
  cancelled: { ok: false, message: "Google Drive wasn't connected." },
  forbidden: { ok: false, message: "You don't have permission to connect Google Drive." },
  wrong_account: { ok: false, message: "Finish connecting Google Drive in the same garage and account you started from." },
  scope: { ok: false, message: "Google Drive wasn't connected: allow access to the files CarVolf saves on Google's screen." },
  failed: { ok: false, message: "Google Drive wasn't connected. Try again." },
} as const;
export type DriveResult = keyof typeof DRIVE_RESULTS;
