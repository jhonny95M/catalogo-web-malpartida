import inertia from '@inertiajs/vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import laravel from 'laravel-vite-plugin';
import { defineConfig, lazyPlugins } from 'vite-plus';

export default defineConfig({
    lint: {
        ignorePatterns: ['wwwroot/**', 'bootstrap/ssr/**', 'bin/**', 'obj/**'],
        options: { denyWarnings: true, typeAware: true, typeCheck: true },
    },
    fmt: {
        printWidth: 120,
        tabWidth: 4,
        singleQuote: true,
        ignorePatterns: ['**/*.md', '**/*.html'],
    },
    plugins: lazyPlugins(() => [
        laravel({
            input: 'resources/js/app.ts',
            // ASP.NET serves static files from wwwroot, where Inertia.Net looks for the manifest and hot file.
            publicDirectory: 'wwwroot',
            buildDirectory: 'build',
            hotFile: 'wwwroot/hot',
            refresh: false,
            detectTls: false,
        }),
        inertia(),
        svelte(),
        tailwindcss(),
    ]),
    test: {
        include: ['resources/js/**/*.test.ts'],
    },
    server: {
        host: 'localhost',
        watch: { ignored: ['**/bin/**', '**/obj/**'] },
    },
});
