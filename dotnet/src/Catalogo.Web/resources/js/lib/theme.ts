export const THEME_STORAGE_KEY = 'theme';

/** Flips light/dark. The initial theme is applied before first paint by the inline script in app.html. */
export function toggleTheme(root: HTMLElement = document.documentElement): 'light' | 'dark' {
    const next = root.classList.contains('dark') ? 'light' : 'dark';
    root.classList.toggle('dark', next === 'dark');
    root.style.colorScheme = next;
    try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
        // Storage can be unavailable (private mode); the toggle still works for this visit...
    }
    return next;
}
