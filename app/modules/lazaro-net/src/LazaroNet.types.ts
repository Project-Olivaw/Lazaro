/** The Bonjour/NSD service type every Lázaro firmware advertises (port 80, TXT `fw ver api id`). */
export type ServiceType = '_lazaro._tcp';

/** A resolved service. `addresses` lists IPv4 first; `host` is null when the platform cannot name it. */
export type ServiceRecord = {
  name: string;
  type: ServiceType;
  host: string | null;
  addresses: string[];
  port: number;
  txt: Record<string, string>;
};

export type ServiceLost = { name: string; type: ServiceType };

export type NetworkEvent = { ssid: string };

/** `POLICY_DENIED` (iOS Local Network off), `PERMISSION` (Android), `BROWSE_FAILED`. */
export type BrowseError = { code: string; message: string };

export type JoinErrorCode = 'USER_DENIED' | 'UNAVAILABLE' | 'UNSUPPORTED' | 'INVALID' | 'INTERNAL';

export type LazaroNetEvents = {
  serviceFound: (e: ServiceRecord) => void;
  serviceLost: (e: ServiceLost) => void;
  networkJoined: (e: NetworkEvent) => void;
  networkLost: (e: NetworkEvent) => void;
  browseError: (e: BrowseError) => void;
};
