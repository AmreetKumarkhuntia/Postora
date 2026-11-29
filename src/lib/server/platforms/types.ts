import type { Publisher } from '../core/types';

export interface Account {
	id: string;
	platform: string;
	label: string;
	/** Set when the login cannot renew itself (Instagram, about 60 days). */
	expiresAt?: string;
}

export interface Accounts {
	platforms: string[];
	list(): Account[];
	/** Runs the platform's login in the browser of this machine. */
	connect(platform: string): Promise<Account[]>;
	disconnect(id: string): Promise<void>;
}

export interface Platforms {
	accounts: Accounts;
	publisher(platform: string): Publisher | undefined;
}

/** What Postora reads from an item of sociocon's listMedia, which types its items as unknown. */
export interface Reel {
	id: string;
	caption?: string;
	permalink?: string;
	timestamp?: string;
}
