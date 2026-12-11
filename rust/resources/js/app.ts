import '../css/app.css';
import { createInertiaApp, router, type ResolvedComponent } from '@inertiajs/svelte';
import { hydrate, mount } from 'svelte';

void createInertiaApp({
    serverHead: true,
    progress: {
        color: '#2f6b4a',
    },
    resolve: (name) => {
        const pages = import.meta.glob<ResolvedComponent>('./pages/**/*.svelte', { eager: true });
        return pages[`./pages/${name}.svelte`];
    },
    setup({ el, App, props }) {
        if (el?.dataset.serverRendered === 'true') {
            hydrate(App, { target: el, props });
        } else if (el) {
            mount(App, { target: el, props });
        }
    },
});

if (import.meta.env.DEV && typeof document !== 'undefined') {
    document.addEventListener('laravel:restarted', (event) => {
        event.preventDefault();
        router.reload();
    });
}
