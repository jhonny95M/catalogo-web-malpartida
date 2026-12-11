import '../css/app.css';
import { createInertiaApp, router, type ResolvedComponent } from '@inertiajs/svelte';

void createInertiaApp({
    serverHead: true,
    progress: {
        color: '#2f6b4a',
    },
    resolve: (name) => {
        const pages = import.meta.glob<ResolvedComponent>('./pages/**/*.svelte', { eager: true });
        return pages[`./pages/${name}.svelte`];
    },
    // No `setup`: the Svelte adapter renders on the server (SSR), hydrates server-rendered
    // markup and mounts otherwise.
});

if (import.meta.env.DEV && typeof document !== 'undefined') {
    document.addEventListener('laravel:restarted', (event) => {
        event.preventDefault();
        router.reload();
    });
}
