import { useLayoutEffect, type RefObject } from 'react';
import '../../css/scroll-reveal.css';

type Rule = { selector: string; variant?: 'up' | 'fade' | 'scale'; stagger?: boolean };
const pages: Record<string, Rule[]> = {
    '/terms': [],
    '/privacy': [],
    '/legal/terms': [],
    '/legal/privacy': [],
    '/': [
        { selector: '.home-hero > :is(.eyebrow, h1, p, .heroactions)', stagger: true },
        { selector: '.home-section > :is(h2, p), #access .sectionhead, .sky-landing .cta' },
        { selector: '.home-showcase, .home-usecases', variant: 'scale' },
        { selector: '.home-industries, .home-faq', variant: 'fade' },
        { selector: '.home-benefits > article, .home-platform > article, .home-security > article, .home-start > article, .login-grid > article', stagger: true },
    ],
    '/features': [
        { selector: '.features-hero > :first-child > :is(p, h1, .features-actions)', stagger: true },
        { selector: '#features-main > section:not(.features-hero, .cta) > :is(h2, p), #features-main .cta' },
        { selector: '.features-hero > :not(:first-child), .fv-demo', variant: 'scale' },
        { selector: '.features-grid > article', stagger: true },
    ],
    '/plans': [
        { selector: '.sky-pricing .hero > :is(.eyebrow, h1, .intro, .billing)', stagger: true },
        { selector: '.sky-pricing .section > :is(h2, p), .sky-pricing .notice, .sky-pricing .cta' },
        { selector: '.plan-sections', variant: 'fade' },
        { selector: '.compare', variant: 'scale' },
        { selector: '.pricing-grid > .plan, .faq > details', stagger: true },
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
