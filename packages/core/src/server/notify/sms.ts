import "server-only";

/*
 * Outbound SMS. There is no SMS/WhatsApp provider yet, so the driver is picked from the
 * environment:
 *   - development/test: the message is written to the server console (the only place a
 *     one-time code may appear in plaintext, and never when NODE_ENV is production);
 *   - production without a provider: nothing is sent and callers get { sent: false } so the
 *     UI can fall back (for gate passes: scan the printed QR instead of the OTP).
 * A real provider plugs in as another driver behind the same sendSms() call.
 */

export type SmsResult = { sent: true; driver: SmsDriverName } | { sent: false; driver: SmsDriverName; reason: string };
export type SmsDriverName = "console" | "none";

type SmsDriver = { name: SmsDriverName; send: (to: string, text: string) => Promise<SmsResult> };

const consoleDriver: SmsDriver = {
  name: "console",
  async send(to, text) {
    console.info(`[sms:console] to ${to}: ${text}`);
    return { sent: true, driver: "console" };
  },
};

const noneDriver: SmsDriver = {
  name: "none",
  async send() {
    return { sent: false, driver: "none", reason: "No SMS provider is configured." };
  },
};

function pickDriver(): SmsDriver {
  if (process.env.NODE_ENV === "production") return noneDriver;
  return consoleDriver;
}

/** Whether a message can go anywhere. False in production until a provider is chosen. */
export const smsAvailable = () => pickDriver() !== noneDriver;

/** Send a text message to an E.164 number (+919829012345). Never throws for delivery failures. */
export async function sendSms(to: string, text: string): Promise<SmsResult> {
  const driver = pickDriver();
  try {
    return await driver.send(to, text);
  } catch (err) {
    console.error(`[sms:${driver.name}] send failed`, err instanceof Error ? err.message : err);
    return { sent: false, driver: driver.name, reason: "The SMS could not be sent." };
  }
}
