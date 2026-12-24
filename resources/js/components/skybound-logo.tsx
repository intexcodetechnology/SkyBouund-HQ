import type { ComponentProps } from 'react';
import { useAppearance } from '@/hooks/use-appearance';
import { skyboundBrand } from '@/lib/brand';
import { cn } from '@/lib/utils';

/**
 * The wordmark. On light surfaces the "S" and "SkyBound" are black; on dark ones they are white.
 * `surface="dark"` is for places that stay dark in both themes (sidebar, public navbar).
 */
export function SkyBoundLogo({
    className,
    surface = 'auto',
    ...props
}: ComponentProps<'img'> & { surface?: 'auto' | 'dark' | 'light' }) {
    const { appearance } = useAppearance();
    const light = surface === 'light' || (surface === 'auto' && appearance !== 'dark');
    return (
        <img
            {...props}
            src={light ? skyboundBrand.logoOnLight : skyboundBrand.logo}
            width={skyboundBrand.logoWidth}
            height={skyboundBrand.logoHeight}
            alt="SkyBound HQ"
            className={cn(
                'skybound-wordmark h-auto w-full min-w-0 object-contain',
                className,
            )}
        />
    );
}

export function SkyBoundIcon({ className, ...props }: ComponentProps<'img'>) {
    return (
        <img
            alt=""
            aria-hidden="true"
            {...props}
            src={skyboundBrand.icon}
            width={40}
            height={40}
            className={cn('skybound-icon object-contain', className)}
        />
    );
}
