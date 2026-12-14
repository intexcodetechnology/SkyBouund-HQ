import { createContext, useContext } from 'react';

export const AppNavigationContext = createContext<{
    mobile: boolean;
    open: boolean;
    toggle: () => void;
} | null>(null);

export function useAppNavigation() {
    return useContext(AppNavigationContext);
}
