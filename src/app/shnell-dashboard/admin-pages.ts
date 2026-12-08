/**
 * The admin console's pages, in one place: the sidebar, the page header and
 * the search all read this list, so a page has one name everywhere and a
 * one-line explanation of what it is for. Plain words, no jargon.
 */
export interface AdminPage {
  tab: string;
  group: string;
  label: string;
  /** What the page is for, shown under its title. */
  help: string;
  icon: string;
  /** Sidebar counter: open alerts or recharges waiting. */
  badge?: 'alerts' | 'recharges';
}

export const ADMIN_PAGES: AdminPage[] = [
  { tab: 'overview', group: 'Today', label: 'Home', icon: 'bi-house-door-fill',
    help: "What happened today and what needs you." },
  { tab: 'alerts', group: 'Today', label: 'To-do & alerts', icon: 'bi-bell-fill', badge: 'alerts',
    help: 'Problems the system flagged. Fix them, then mark them done.' },
  { tab: 'live-map', group: 'Today', label: 'Live map', icon: 'bi-geo-alt-fill',
    help: 'Where every driver is right now, with their vehicles and current trip.' },
  { tab: 'assistant', group: 'Today', label: 'Ask the AI', icon: 'bi-stars',
    help: 'Ask questions about your data in plain words. It can read, never change.' },

  { tab: 'deals', group: 'Orders', label: 'All orders', icon: 'bi-receipt',
    help: 'Every order with its customer, driver, price and progress.' },
  { tab: 'unmatched', group: 'Orders', label: 'Orders without a driver', icon: 'bi-hourglass-split',
    help: 'Orders no driver took in time. Search again or pick a driver yourself.' },
  { tab: 'dispatch-order', group: 'Orders', label: 'Assign a driver', icon: 'bi-send-plus-fill',
    help: 'Give an order to a driver by hand.' },
  { tab: 'shared-freight', group: 'Orders', label: 'Shared freight', icon: 'bi-boxes',
    help: 'Customers paying for their share of a truck: settings, shipments, runs and lanes.' },

  { tab: 'users', group: 'People', label: 'Customers & drivers', icon: 'bi-people-fill',
    help: 'Everyone with a Shnell account. Search, call, notify or block.' },
  { tab: 'verifications', group: 'People', label: 'Identity checks', icon: 'bi-person-vcard',
    help: "Drivers' ID card and driving licence. The AI decides clear cases; you decide the rest." },
  { tab: 'vehicles', group: 'People', label: 'Vehicle checks', icon: 'bi-truck',
    help: 'Vehicles drivers registered. The AI decides clear cases; you decide the rest.' },
  { tab: 'business', group: 'People', label: 'Business sign-ups', icon: 'bi-building-add',
    help: 'Companies asking for a Shnell Business account.' },
  { tab: 'account', group: 'People', label: 'Look up an account', icon: 'bi-person-badge-fill',
    help: 'Everything about one person: profile, documents, vehicles, trips and money.' },

  { tab: 'finance', group: 'Money', label: 'Money', icon: 'bi-wallet2', badge: 'recharges',
    help: 'Wallets, commissions and wallet top-ups waiting for approval.' },
  { tab: 'activity', group: 'Money', label: 'History', icon: 'bi-journal-text',
    help: 'Who did what and when: admins, the AI and the system.' },

  { tab: 'countries', group: 'Countries', label: 'Country view', icon: 'bi-globe-europe-africa',
    help: "One country's drivers, orders, money, map and services: what its country admin sees." },
  { tab: 'admins', group: 'Countries', label: 'Admins', icon: 'bi-shield-lock-fill',
    help: 'Who manages which country. Approve, reject or ban admin requests.' },

  { tab: 'settings', group: 'Settings', label: 'Prices & settings', icon: 'bi-sliders',
    help: 'Vehicle types and prices, commission, countries and app switches.' },
  { tab: 'notifications', group: 'Settings', label: 'Send a message', icon: 'bi-megaphone-fill',
    help: 'Send a notification to one person or to a group.' },
];

export function adminPage(tab: string): AdminPage | undefined {
  return ADMIN_PAGES.find((p) => p.tab === tab);
}
