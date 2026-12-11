<script lang="ts">
    import Icon from '../Icon.svelte';
    import { CATEGORIES, CATEGORY_IMAGES, type Category } from '@/lib/domain/products';

    let { category = $bindable() }: { category: Category | 'Todos' } = $props();

    const options: (Category | 'Todos')[] = ['Todos', ...CATEGORIES];
</script>

<nav aria-label="Categorías" class="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
    <ul class="flex gap-3 sm:gap-5">
        {#each options as option (option)}
            <li>
                <button
                    type="button"
                    onclick={() => (category = option)}
                    aria-pressed={option === category}
                    class="group flex w-20 flex-col items-center gap-1.5 sm:w-28"
                >
                    <span
                        class={[
                            'relative grid size-20 place-items-center overflow-hidden rounded-xl border-2 bg-card transition sm:size-28',
                            option === category ? 'border-primary' : 'border-border group-hover:border-primary/40',
                        ]}
                    >
                        {#if option === 'Todos'}
                            <Icon name="layout-grid" class="size-8 text-primary" />
                        {:else}
                            <img
                                src={CATEGORY_IMAGES[option]}
                                alt=""
                                width="112"
                                height="112"
                                loading="lazy"
                                class="size-full object-cover"
                            />
                        {/if}
                    </span>
                    <span class={['text-xs sm:text-sm', option === category ? 'font-bold text-primary' : 'text-foreground']}>
                        {option}
                    </span>
                </button>
            </li>
        {/each}
    </ul>
</nav>
