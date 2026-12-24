<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" @class(['dark' => ($appearance ?? 'dark') == 'dark'])>
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">

        {{-- Resolve the server-selected layout and account preference before the first paint. --}}
        <script>
            (function () {
                var theme = @json($themeContext ?? ['scope' => 'public', 'userId' => null, 'preference' => 'dark']);
                window.__SKYBOUND_THEME__ = theme;
                var mode = theme.scope === 'authenticated' ? theme.preference : 'light';
                if (['light', 'dark'].indexOf(mode) === -1) mode = 'dark';
                var dark = mode === 'dark';
                document.documentElement.classList.toggle('dark', dark);
                document.documentElement.dataset.appearance = mode;
                document.documentElement.dataset.theme = dark ? 'dark' : 'light';
                document.documentElement.dataset.themeScope = theme.scope;
                document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
                var collapsed = null;
                var sidebarRole = @json($page['props']['auth']['portalRole'] ?? 'subscriber');
                var sidebarUser = theme.scope === 'authenticated' && theme.userId ? String(theme.userId) : '';
                try {
                    if (sidebarUser) {
                        var legacySidebarKey = 'skybound.sidebar.collapsed.user.' + sidebarUser;
                        var sidebarKey = legacySidebarKey + '.role.' + sidebarRole;
                        collapsed = localStorage.getItem(sidebarKey);
                        if (collapsed === null) {
                            collapsed = localStorage.getItem(legacySidebarKey);
                            if (collapsed === 'true' || collapsed === 'false') localStorage.setItem(sidebarKey, collapsed);
                        }
                        if (collapsed === null && !localStorage.getItem('skybound.sidebar.legacy-owner')) {
                            var legacy = localStorage.getItem('skybound.sidebar.collapsed');
                            if (legacy === 'true' || legacy === 'false') {
                                collapsed = legacy;
                                localStorage.setItem(sidebarKey, legacy);
                                localStorage.setItem('skybound.sidebar.legacy-owner', sidebarUser);
                            }
                        }
                    }
                } catch (error) {}
                document.documentElement.dataset.sidebarUser = sidebarUser;
                document.documentElement.dataset.sidebarRole = sidebarRole;
                if (collapsed !== 'true' && collapsed !== 'false') collapsed = 'false';
                document.documentElement.dataset.sidebarCollapsed = collapsed;
            })();
        </script>
        <style>html { background: #0C0C0C; color-scheme: dark; } html:not(.dark)[data-appearance] { background: #F5F3ED; color-scheme: light; }</style>

        <link rel="icon" href="/favicon.ico?v=sb-6" sizes="16x16 32x32 48x48 64x64 256x256" type="image/x-icon">
        <link rel="icon" href="/brand/favicon-32.png?v=sb-6" sizes="32x32" type="image/png">
        <link rel="icon" href="/brand/favicon-16.png?v=sb-6" sizes="16x16" type="image/png">
        <link rel="apple-touch-icon" href="/apple-touch-icon.png?v=sb-6" sizes="180x180">
        <link rel="manifest" href="/site.webmanifest?v=sb-6">
        <meta name="theme-color" content="#0C0C0C">
        <meta name="application-name" content="SkyBound HQ">
        <meta name="apple-mobile-web-app-title" content="SkyBound HQ">

        <link rel="preload" href="/fonts/raleway/raleway-variable.ttf" as="font" type="font/ttf" crossorigin>

        @viteReactRefresh
        @vite(['resources/css/app.css', 'resources/js/app.tsx', "resources/js/pages/{$page['component']}.tsx"])
        <x-inertia::head>
            <title>{{ config('app.name', 'Laravel') }}</title>
        </x-inertia::head>
    </head>
    <body class="font-sans antialiased">
        <x-inertia::app />
    </body>
</html>
