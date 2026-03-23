/**
 * Dashboard.jsx
 * =============
 * Place at: src/pages/Dashboard.jsx
 */

import { useState, useCallback, useRef } from 'react'
import { crashApi, useFetch } from '../services/api'
import { useSocket } from '../hooks/useSocket'
import AlertCard from '../components/AlertCard'
import MapView from '../components/MapView'

export default function Dashboard() {
    const [events, setEvents] = useState([])
    const [stats, setStats] = useState(null)
    const [mapFocus, setMapFocus] = useState(null)
    const [newIds, setNewIds] = useState(new Set())
    const [filter, setFilter] = useState('ALL')
    const listRef = useRef(null)

    // Initial load
    const { loading, error, refetch } = useFetch(
        useCallback(async () => {
            const [evRes, stRes] = await Promise.all([
                crashApi.getEvents(50),
                crashApi.getStats(),
            ])
            setEvents(evRes.events || [])
            setStats(stRes.stats || null)
        }, [])
    )

    // New crash via WebSocket
    useSocket('crash_alert', useCallback((data) => {
        const newEvent = {
            id: data.event_id,
            device_id: data.device_id,
            rider_name: data.rider_name,
            severity: data.severity,
            status: 'PENDING',
            ml_confidence: data.confidence,
            latitude: data.latitude,
            longitude: data.longitude,
            timestamp: data.timestamp,
        }
        setEvents(prev => [newEvent, ...prev])
        setNewIds(prev => new Set([...prev, data.event_id]))
        setStats(prev => prev ? {
            ...prev,
            total: (prev.total || 0) + 1,
            pending: (prev.pending || 0) + 1,
            [data.severity?.toLowerCase()]: (prev[data.severity?.toLowerCase()] || 0) + 1,
        } : prev)
        listRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
    }, []))

    // Hospital/police names updated
    useSocket('crash_update', useCallback((data) => {
        setEvents(prev => prev.map(e =>
            e.id === data.event_id ? { ...e, ...data } : e
        ))
    }, []))

    // Resolved from another session
    useSocket('crash_resolved', useCallback((data) => {
        setEvents(prev => prev.map(e =>
            e.id === data.event_id ? { ...e, status: data.status } : e
        ))
    }, []))

    function handleResolve(id, status) {
        setEvents(prev => prev.map(e => e.id === id ? { ...e, status } : e))
        setStats(prev => {
            if (!prev) return prev
            return {
                ...prev,
                pending: Math.max(0, (prev.pending || 0) - 1),
                [status.toLowerCase()]: (prev[status.toLowerCase()] || 0) + 1,
            }
        })
    }

    const filtered = events.filter(e => {
        if (filter === 'ALL') return true
        if (filter === 'PENDING') return e.status === 'PENDING' || e.status === 'ALERTED'
        return e.severity === filter
    })

    const statCards = [
        { label: 'TOTAL EVENTS', value: stats?.total ?? '—', color: '#E8FF47', sub: 'all time', pulse: false },
        { label: 'PENDING', value: (stats?.pending ?? 0) + (stats?.alerted ?? 0), color: '#FF8C00', sub: 'needs attention', pulse: ((stats?.pending ?? 0) + (stats?.alerted ?? 0)) > 0 },
        { label: 'HIGH SEVERITY', value: stats?.high ?? '—', color: '#FF4444', sub: 'critical crashes', pulse: (stats?.high ?? 0) > 0 },
        { label: 'RESOLVED', value: stats?.resolved ?? '—', color: '#22C55E', sub: 'closed events', pulse: false },
    ]

    const FILTERS = ['ALL', 'PENDING', 'HIGH', 'MEDIUM', 'LOW']

    return (
        <div className="flex flex-col" style={{ height: 'calc(100vh - 49px)' }}>

            {/* Stat cards */}
            <div className="flex-shrink-0 grid grid-cols-4 gap-3 px-5 py-4
                      border-b border-helmet-border bg-helmet-surface">
                {statCards.map(card => <StatCard key={card.label} {...card} />)}
            </div>

            {/* List + Map */}
            <div className="flex flex-1 min-h-0">

                {/* Left: alert list */}
                <div className="flex flex-col w-[400px] flex-shrink-0 border-r border-helmet-border">

                    {/* Filter bar */}
                    <div className="flex-shrink-0 flex items-center gap-1.5 px-4 py-2.5
                          border-b border-helmet-border bg-helmet-surface">
                        {FILTERS.map(f => (
                            <button
                                key={f}
                                onClick={() => setFilter(f)}
                                className="font-display text-xs px-2.5 py-1 rounded transition-colors"
                                style={{
                                    background: filter === f ? '#E8FF47' : 'transparent',
                                    color: filter === f ? '#0A0C10' : '#6B7280',
                                    border: filter === f ? 'none' : '1px solid #1E2128',
                                }}
                            >
                                {f}
                            </button>
                        ))}
                        <button
                            onClick={refetch}
                            className="ml-auto font-display text-xs text-gray-600
                         hover:text-accent transition-colors px-2 py-1"
                        >
                            REFRESH
                        </button>
                    </div>

                    {/* Cards */}
                    <div ref={listRef} className="flex-1 overflow-y-auto p-3 space-y-2.5">
                        {loading && (
                            <div className="flex items-center justify-center py-12">
                                <span className="font-display text-xs text-gray-600 tracking-widest animate-pulse">
                                    LOADING...
                                </span>
                            </div>
                        )}
                        {error && (
                            <div className="p-3 rounded-lg border border-red-900 bg-red-950">
                                <p className="font-display text-xs text-red-400">BACKEND UNREACHABLE</p>
                                <p className="text-xs text-gray-500 mt-1">{error}</p>
                            </div>
                        )}
                        {!loading && !error && filtered.length === 0 && (
                            <div className="flex flex-col items-center justify-center py-16 gap-2">
                                <div className="w-8 h-8 rounded-full border border-helmet-border
                                flex items-center justify-center">
                                    <div className="w-2 h-2 rounded-full bg-low" />
                                </div>
                                <p className="font-display text-xs text-gray-600 tracking-widest">NO EVENTS</p>
                            </div>
                        )}
                        {!loading && filtered.map(event => (
                            <AlertCard
                                key={event.id}
                                event={event}
                                isNew={newIds.has(event.id)}
                                onResolve={handleResolve}
                                onMapFocus={setMapFocus}
                            />
                        ))}
                    </div>

                    {/* Footer count */}
                    <div className="flex-shrink-0 px-4 py-2 border-t border-helmet-border bg-helmet-surface">
                        <span className="font-display text-xs text-gray-600">
                            {filtered.length} EVENT{filtered.length !== 1 ? 'S' : ''}
                            {filter !== 'ALL' && ` · ${filter}`}
                        </span>
                    </div>
                </div>

                {/* Right: map */}
                <div className="flex-1 min-w-0 relative bg-helmet-bg">
                    <MapView
                        events={events}
                        activeCrash={mapFocus}
                        height="100%"
                        onEventClick={setMapFocus}
                    />

                    {/* Map badge */}
                    <div className="absolute top-3 left-3 z-[999] bg-helmet-surface
                          border border-helmet-border rounded-lg px-3 py-1.5
                          flex items-center gap-2">
                        <div className="w-1.5 h-1.5 rounded-full bg-accent" />
                        <span className="font-display text-xs text-accent tracking-widest">LIVE MAP</span>
                        {events.filter(e => e.latitude).length > 0 && (
                            <span className="font-display text-xs text-gray-600">
                                · {events.filter(e => e.latitude).length} PINS
                            </span>
                        )}
                    </div>

                    {/* Selected crash chip */}
                    {mapFocus && (
                        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-[999]
                            bg-helmet-surface border border-helmet-border
                            rounded-lg px-4 py-2.5 flex items-center gap-4
                            min-w-[260px]">
                            <div>
                                <p className="font-display text-xs text-gray-500 tracking-widest">SELECTED</p>
                                <p className="text-white text-sm font-medium mt-0.5">
                                    {mapFocus.rider_name || mapFocus.device_id}
                                </p>
                            </div>
                            <div className="ml-auto flex items-center gap-2">
                                <span
                                    className="font-display text-xs px-2 py-0.5 rounded"
                                    style={{
                                        color: mapFocus.severity === 'HIGH' ? '#FF4444' : mapFocus.severity === 'MEDIUM' ? '#FF8C00' : '#22C55E',
                                        background: mapFocus.severity === 'HIGH' ? '#FF444420' : mapFocus.severity === 'MEDIUM' ? '#FF8C0020' : '#22C55E20',
                                    }}
                                >
                                    {mapFocus.severity}
                                </span>
                                <button
                                    onClick={() => setMapFocus(null)}
                                    className="font-display text-xs text-gray-600 hover:text-gray-400 transition-colors"
                                >
                                    ✕
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}

function StatCard({ label, value, color, sub, pulse }) {
    return (
        <div
            className="rounded-xl border px-4 py-3"
            style={{ background: color + '08', borderColor: color + '30' }}
        >
            <div className="flex items-center justify-between mb-1">
                <span className="font-display text-xs text-gray-500 tracking-widest">{label}</span>
                {pulse && (
                    <div className="w-1.5 h-1.5 rounded-full pulse-high" style={{ background: color }} />
                )}
            </div>
            <p className="font-display text-2xl font-medium" style={{ color }}>{value}</p>
            <p className="font-display text-xs text-gray-600 mt-0.5">{sub}</p>
        </div>
    )
}