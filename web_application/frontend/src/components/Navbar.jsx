import { NavLink } from 'react-router-dom'
import { useSocket } from '../hooks/useSocket'
import { useState } from 'react'

export default function Navbar() {
    const [connected, setConnected] = useState(false)
    const [alertCount, setAlertCount] = useState(0)

    useSocket('connect', () => setConnected(true))
    useSocket('disconnect', () => setConnected(false))
    useSocket('crash_alert', () => setAlertCount(n => n + 1))
    useSocket('crash_resolved', () => setAlertCount(n => Math.max(0, n - 1)))

    const linkClass = ({ isActive }) =>
        `font-display text-xs tracking-widest px-3 py-1.5 rounded transition-colors ${isActive
            ? 'text-helmet-bg bg-accent'
            : 'text-gray-400 hover:text-accent'
        }`

    return (
        <header className="flex items-center justify-between px-6 py-3 bg-helmet-surface border-b border-helmet-border">
            {/* Logo */}
            <div className="flex items-center gap-3">
                <div className="w-7 h-7 rounded-full bg-accent flex items-center justify-center">
                    <span className="font-display text-helmet-bg text-xs font-medium">SH</span>
                </div>
                <span className="font-display text-accent text-sm tracking-widest">SMARTHELMET</span>
            </div>

            {/* Nav links */}
            <nav className="flex items-center gap-2">
                <NavLink to="/dashboard" className={linkClass}>DASHBOARD</NavLink>
                <NavLink to="/route-planner" className={linkClass}>ROUTE PLANNER</NavLink>
                <NavLink to="/settings" className={linkClass}>SETTINGS</NavLink>
            </nav>

            {/* Status + alert badge */}
            <div className="flex items-center gap-4">
                {alertCount > 0 && (
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-high-bg border border-high">
                        <div className="w-1.5 h-1.5 rounded-full bg-high pulse-high" />
                        <span className="font-display text-high text-xs">{alertCount} ALERT{alertCount > 1 ? 'S' : ''}</span>
                    </div>
                )}
                <div className="flex items-center gap-1.5">
                    <div className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-low' : 'bg-gray-600'}`} />
                    <span className="font-display text-xs text-gray-500">
                        {connected ? 'LIVE' : 'OFFLINE'}
                    </span>
                </div>
            </div>
        </header>
    )
}