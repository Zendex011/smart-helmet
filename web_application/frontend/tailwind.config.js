/** @type {import('tailwindcss').Config} */
export default {
    content: ['./index.html', './src/**/*.{js,jsx}'],
    theme: {
        extend: {
            colors: {
                // Brand
                helmet: {
                    bg: '#0A0C10',
                    surface: '#111318',
                    border: '#1E2128',
                    muted: '#2A2D36',
                },
                accent: {
                    DEFAULT: '#E8FF47',   // sharp yellow-green — the "one color" of the UI
                    dim: '#B8CC38',
                },
                // Severity
                high: { DEFAULT: '#FF4444', bg: '#1A0A0A' },
                medium: { DEFAULT: '#FF8C00', bg: '#1A1000' },
                low: { DEFAULT: '#22C55E', bg: '#0A1A0A' },
            },
            fontFamily: {
                display: ['"DM Mono"', 'monospace'],
                body: ['"IBM Plex Sans"', 'sans-serif'],
            },
        },
    },
    plugins: [],
}