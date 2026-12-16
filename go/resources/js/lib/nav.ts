export type NavGroup = 'Cliente' | 'Admin';
export type NavIconName = 'store' | 'shopping-cart' | 'scan-barcode' | 'truck' | 'boxes' | 'layout-dashboard';
export type NavLink = { href: string; label: string; icon: NavIconName; group: NavGroup };

export const NAV_LINKS: NavLink[] = [
    { href: '/', label: 'Catálogo', icon: 'store', group: 'Cliente' },
    { href: '/carrito', label: 'Cotizador', icon: 'shopping-cart', group: 'Cliente' },
    { href: '/pos', label: 'POS', icon: 'scan-barcode', group: 'Admin' },
    { href: '/ruta', label: 'Ruta', icon: 'truck', group: 'Admin' },
    { href: '/inventario', label: 'Inventario', icon: 'boxes', group: 'Admin' },
    { href: '/dashboard', label: 'Dashboard', icon: 'layout-dashboard', group: 'Admin' },
];

export const NAV_GROUPS = (['Cliente', 'Admin'] as const).map((name) => ({
    name,
    links: NAV_LINKS.filter((link) => link.group === name),
}));

/** `/` only matches itself; other links also match their sub-paths. */
export function isActive(href: string, url: string): boolean {
    const path = url.split(/[?#]/)[0];
    return href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`);
}
