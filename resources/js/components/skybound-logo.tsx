import type { ComponentProps } from 'react';
import { skyboundBrand } from '@/lib/brand';
import { cn } from '@/lib/utils';

export function SkyBoundLogo({ className, ...props }: ComponentProps<'img'>) {
    return (
        <img
            {...props}
            src={skyboundBrand.logo}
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
