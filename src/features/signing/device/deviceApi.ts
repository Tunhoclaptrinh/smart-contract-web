import { ApiClient } from "@scw/api-client";

/** A device session issued for the signed-in person, used against the remote signing device API. */
export interface DeviceSession {
  token: string;
  expiresAt: string;
  /** Gateway path of the signing service, e.g. /signer-api. */
  baseUrl: string;
  certificate: {
    serial: string;
    commonName: string;
    issuer: string;
    notAfter: string;
  };
}

export type DeviceChannel = "MOBILE_APP" | "USB_TOKEN";
export type DeviceStatus =
  "PENDING" | "SIGNED" | "REJECTED" | "EXPIRED" | "CANCELLED";

/** A signing request as the person's device sees it from the remote signing service. */
export interface DeviceTransaction {
  id: string;
  status: DeviceStatus;
  channel: DeviceChannel;
  display: { title: string; relyingParty: string; reference: string };
  hash: string;
  confirmationCode: string;
  createdAt: string;
  expiresAt: string;
  finishedAt: string | null;
}

export interface DeviceCredential {
  id: string;
  certificate: {
    serial: string;
    subject: { commonName: string; organization: string };
    issuer: { commonName: string };
    notBefore: string;
    notAfter: string;
    keyFingerprint: string;
  };
  locked: boolean;
  lockedUntil: string | null;
  triesLeft: number;
  /** The demo PIN every subscriber starts with; shown on the simulated device. */
  demoPin: string;
}

/**
 * The current gateway does not expose `/signing/device-session` (simulator challenges are handled
 * via `/signing-sessions/:id/steps/:n/challenge`), so no standalone device session is active unless
 * overridden by a provider test mock.
 */
export const getDeviceSession = async (): Promise<DeviceSession | null> => null;

/** A client of the signing service's device API, authenticated by the device session token. */
export const deviceClient = (session: DeviceSession) =>
  new ApiClient({ baseUrl: session.baseUrl, getToken: () => session.token });
