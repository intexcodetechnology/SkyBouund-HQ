import { useLayoutEffect, type RefObject } from 'react';
import '../../css/scroll-reveal.css';

type Rule = { selector: string; variant?: 'up' | 'fade' | 'scale'; stagger?: boolean };
const pages: Record<string, Rule[]> = {
    '/terms': [],
    '/privacy': [],
    '/legal/terms': [],
    '/legal/privacy': [],
    '/': [
        { selector: '.mk-hero .mk-wrap:not(.mk-hero-grid) > *, .mk-hero-grid > div:first-child > *', stagger: true },
        { selector: '.mk-hero .mk-mock', variant: 'scale' },
        { selector: '.mk-industries .mk-wrap, .mk-faq-list', variant: 'fade' },
        { selector: '.mk-head, .mk-feature > div:first-child, .mk-faq > div:first-child, .mk-cta .mk-wrap > *' },
        { selector: '.mk-section .mk-mock, .mk-demo', variant: 'scale' },
        { selector: '.mk-steps > li, .mk-items > div, .mk-cols > div, .mk-cards > article, .mk-plans > article', stagger: true },
        { selector: '.mk-notice', variant: 'fade' },
    ],
    '/features': [
        { selector: '.mk-hero .mk-wrap:not(.mk-hero-grid) > *, .mk-hero-grid > div:first-child > *', stagger: true },
        { selector: '.mk-hero .mk-mock', variant: 'scale' },
        { selector: '.mk-industries .mk-wrap, .mk-faq-list', variant: 'fade' },
        { selector: '.mk-head, .mk-feature > div:first-child, .mk-faq > div:first-child, .mk-cta .mk-wrap > *' },
        { selector: '.mk-section .mk-mock, .mk-demo', variant: 'scale' },
        { selector: '.mk-steps > li, .mk-items > div, .mk-cols > div, .mk-cards > article, .mk-plans > article', stagger: true },
        { selector: '.mk-notice', variant: 'fade' },
    ],
    '/plans': [
        { selector: '.mk-hero .mk-wrap:not(.mk-hero-grid) > *, .mk-hero-grid > div:first-child > *', stagger: true },
        { selector: '.mk-hero .mk-mock', variant: 'scale' },
        { selector: '.mk-industries .mk-wrap, .mk-faq-list', variant: 'fade' },
        { selector: '.mk-head, .mk-feature > div:first-child, .mk-faq > div:first-child, .mk-cta .mk-wrap > *' },
        { selector: '.mk-section .mk-mock, .mk-demo', variant: 'scale' },
        { selector: '.mk-steps > li, .mk-items > div, .mk-cols > div, .mk-cards > article, .mk-plans > article', stagger: true },
        { selector: '.mk-notice', variant: 'fade' },
    ],
};

/** Progressive enhancement: unmarked content is visible; each target enters only once. */
export function usePublicScrollReveal(root: RefObject<HTMLElement | null>, path: string | null) {
    useLayoutEffect(() => {
        const container = root.current;
        const rules = path ? pages[path] : undefined;
        const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
        if (!container || !rules || motion.matches || typeof window.IntersectionObserver !== 'function') return;

        const targets = new Set<HTMLElement>();
        const finish = (node: HTMLElement) => {
            node.dataset.revealState = 'shown';
        };
        const observer = new IntersectionObserver(entries => {
            for (const entry of entries) {
                if (!entry.isIntersecting || entry.intersectionRatio < 0.18) continue;
                const node = entry.target as HTMLElement;
                if (node.dataset.revealState !== 'pending') continue;
                node.dataset.revealState = 'entering';
                observer.unobserve(node);
            }
        }, { threshold: 0.18 });

        for (const { selector, variant = 'up', stagger } of [
            ...rules,
            { selector: '.public-footer-grid > *', stagger: true } as Rule,
        ]) {
            for (const node of container.querySelectorAll<HTMLElement>(selector)) {
                if (targets.has(node)) continue;
                targets.add(node);
                node.dataset.scrollReveal = variant;
                node.dataset.revealState = 'pending';
                if (stagger) {
                    const siblings = Array.from(node.parentElement?.children ?? []);
                    node.style.setProperty('--reveal-delay', `${Math.min(siblings.indexOf(node), 5) * 100}ms`);
                }
                observer.observe(node);
            }
        }
        const complete = (event: AnimationEvent) => {
            if (event.target instanceof HTMLElement && targets.has(event.target) && event.animationName.startsWith('sky-reveal-')) finish(event.target);
        };
        const focus = (event: FocusEvent) => {
            if (!(event.target instanceof Element)) return;
            const node = event.target.closest<HTMLElement>('[data-scroll-reveal]');
            if (node && targets.has(node)) {
                observer.unobserve(node);
                finish(node);
            }
        };
        const reduce = () => {
            if (!motion.matches) return;
            observer.disconnect();
            targets.forEach(finish);
        };
        container.addEventListener('animationend', complete);
        container.addEventListener('focusin', focus);
        motion.addEventListener('change', reduce);
        return () => {
            observer.disconnect();
            container.removeEventListener('animationend', complete);
            container.removeEventListener('focusin', focus);
            motion.removeEventListener('change', reduce);
            for (const node of targets) {
                delete node.dataset.scrollReveal;
                delete node.dataset.revealState;
                node.style.removeProperty('--reveal-delay');
            }
        };
    }, [root, path]);
}
