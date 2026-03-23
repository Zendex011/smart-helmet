/**
 * RoutePlanner.jsx
 * ================
 * Place at: src/pages/RoutePlanner.jsx
 *
 * Left panel:  address inputs, route stats, risk score, crash warnings, directions
 * Right panel: Leaflet map with route polyline + crash markers near route
 *
 * Calls POST /api/route/calculate  (your router.py wrapped in a Flask route)
 * Falls back gracefully if that endpoint is not yet wired up.
 */

import { useState, useEffect, useRef, useCallback } from 'react'
import { crashApi } from '../services/api'
import {
    MAP_CONFIG,
    eventsToMarkerData,
    createCrashIcon,
    buildCrashPopup,
} from '../services/mapService'
import L from 'leaflet'

const SEVERITY_COLOR = { HIGH: '#FF4444', MEDIUM: '#FF8C00', LOW: '#22C55E' }

function haversine([lat1, lon1], [lat2, lon2]) {
    const R = 6371
    const dL = (lat2 - lat1) * Math.PI / 180
    const dN = (lon2 - lon1) * Math.PI / 180
    const a = Math.sin(dL / 2) ** 2 +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dN / 2) ** 2
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function getCrashesNearRoute(crashes, polyline, radiusKm = 0.3) {
    if (!polyline?.length) return []
    return crashes.filter(c => {
        if (!c.latitude || !c.longitude) return false
        return polyline.some(pt => haversine(pt, [c.latitude, c.longitude]) <= radiusKm)
    })
}

export default function RoutePlanner() {
    const [origin, setOrigin] = useState('')
    const [destination, setDestination] = useState('')
    const [route, setRoute] = useState(null)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState(null)
    const [allCrashes, setAllCrashes] = useState([])
    const [nearCrashes, setNearCrashes] = useState([])
    const [riskScore, setRiskScore] = useState(null)

    const containerRef = useRef(null)
    const mapRef = useRef(null)
    const crashLayerRef = useRef(null)
    const routeLayerRef = useRef(null)

    // Load crash events for overlay
    useEffect(() => {
        crashApi.getEvents(100)
            .then(res => setAllCrashes(res.events || []))
            .catch(() => { })
    }, [])

    // Init Leaflet map
    useEffect(() => {
        if (mapRef.current || !containerRef.current) return
        const map = L.map(containerRef.current, {
            center: MAP_CONFIG.defaultCenter,
            zoom: MAP_CONFIG.defaultZoom,
            attributionControl: false,
            zoomControl: true,
        })
        L.tileLayer(MAP_CONFIG.tileUrl).addTo(map)
        crashLayerRef.current = L.layerGroup().addTo(map)
        mapRef.current = map
        return () => { map.remove(); mapRef.current = null }
    }, [])

    // Draw all crashes on initial load
    useEffect(() => {
        const layer = crashLayerRef.current
        if (!layer) return
        layer.clearLayers()
        eventsToMarkerData(allCrashes).forEach(event => {
            L.marker([event.latitude, event.longitude], { icon: createCrashIcon(event.severity) })
                .bindPopup(buildCrashPopup(event), { maxWidth: 240 })
                .addTo(layer)
        })
    }, [allCrashes])

    // Draw route + nearby crash highlights
    useEffect(() => {
        const map = mapRef.current
        if (!map) return
        if (routeLayerRef.current) {
            routeLayerRef.current.remove()
            routeLayerRef.current = null
        }
        if (!route?.polyline?.length) return

        const layer = L.layerGroup().addTo(map)

        // Route line
        L.polyline(route.polyline, {
            color: '#E8FF47', weight: 3, opacity: 0.85,
        }).addTo(layer)

        // Origin dot
        L.marker(route.polyline[0], {
            icon: L.divIcon({
                html: `<div style="width:12px;height:12px;border-radius:50%;
                           background:#E8FF47;border:2px solid #0A0C10;
                           box-shadow:0 0 8px rgba(232,255,71,0.5)"></div>`,
                className: '', iconSize: [12, 12], iconAnchor: [6, 6],
            })
        }).bindPopup(`<span style="font-family:'DM Mono',monospace;font-size:11px;color:#E8FF47">ORIGIN</span>`)
            .addTo(layer)

        // Destination square
        const last = route.polyline[route.polyline.length - 1]
        L.marker(last, {
            icon: L.divIcon({
                html: `<div style="width:12px;height:12px;border-radius:3px;
                           background:#E8FF47;border:2px solid #0A0C10;
                           box-shadow:0 0 8px rgba(232,255,71,0.5)"></div>`,
                className: '', iconSize: [12, 12], iconAnchor: [6, 6],
            })
        }).bindPopup(`<span style="font-family:'DM Mono',monospace;font-size:11px;color:#E8FF47">DESTINATION</span>`)
            .addTo(layer)

        routeLayerRef.current = layer
        map.fitBounds(L.latLngBounds(route.polyline), { padding: [40, 40] })
    }, [route])

    async function geocode(query) {
        // Accept raw "lat, lon" input directly — skip Nominatim
        const coordMatch = query.trim().match(/^(-?\d+\.?\d*),\s*(-?\d+\.?\d*)$/)
        if (coordMatch) {
            return [parseFloat(coordMatch[1]), parseFloat(coordMatch[2])]
        }
        const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1`
        const res = await fetch(url, { headers: { 'Accept-Language': 'en' } })
        const data = await res.json()
        if (!data.length) throw new Error(`Location not found: "${query}"`)
        return [parseFloat(data[0].lat), parseFloat(data[0].lon)]
    }

    async function calculateRoute() {
        if (!origin.trim() || !destination.trim()) return
        setLoading(true)
        setError(null)
        setRoute(null)
        setNearCrashes([])
        setRiskScore(null)

        try {
            const [originCoord, destCoord] = await Promise.all([
                geocode(origin),
                geocode(destination),
            ])

            const res = await fetch('/api/route/calculate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ origin: originCoord, destination: destCoord }),
            })

            if (!res.ok) throw new Error(`Route API returned ${res.status} — is route_routes.py registered in app.py?`)
            const data = await res.json()
            if (!data.success) throw new Error(data.error || 'Route calculation failed')

            setRoute(data)

            const nearby = getCrashesNearRoute(allCrashes, data.polyline, 0.3)
            setNearCrashes(nearby)

            const highCount = nearby.filter(c => c.severity === 'HIGH').length
            const medCount = nearby.filter(c => c.severity === 'MEDIUM').length
            setRiskScore(Math.min(100, highCount * 30 + medCount * 15 + nearby.length * 5))

        } catch (err) {
            setError(err.message)
        } finally {
            setLoading(false)
        }
    }

    const riskColor = riskScore === null ? '#6B7280'
        : riskScore >= 60 ? '#FF4444'
            : riskScore >= 30 ? '#FF8C00'
                : '#22C55E'

    const riskLabel = riskScore === null ? '—'
        : riskScore >= 60 ? 'HIGH RISK'
            : riskScore >= 30 ? 'MODERATE'
                : 'SAFE ROUTE'

    return (
        <div className="flex" style={{ height: 'calc(100vh - 49px)' }}>

            {/* ── Left panel ──────────────────────────────────────────────────── */}
            <div className="flex flex-col w-[380px] flex-shrink-0
                      border-r border-helmet-border overflow-y-auto">

                {/* Header */}
                <div className="flex-shrink-0 px-5 py-4 border-b border-helmet-border bg-helmet-surface">
                    <h2 className="font-display text-sm text-accent tracking-widest">ROUTE PLANNER</h2>
                    <p className="text-xs text-gray-500 mt-0.5">Plan a trip · see crash history along the way</p>
                </div>

                <div className="p-4 space-y-4">

                    {/* Origin */}
                    <div>
                        <label className="font-display text-xs text-gray-500 tracking-widest block mb-1.5">
                            ORIGIN
                        </label>
                        <div className="relative">
                            <div className="absolute left-3 top-1/2 -translate-y-1/2
                              w-2 h-2 rounded-full bg-accent" />
                            <input
                                value={origin}
                                onChange={e => setOrigin(e.target.value)}
                                onKeyDown={e => e.key === 'Enter' && calculateRoute()}
                                placeholder="e.g. Chennai Central"
                                className="w-full bg-helmet-bg border border-helmet-border rounded-lg
                           pl-8 pr-3 py-2.5 text-sm text-white placeholder-gray-600
                           focus:outline-none focus:border-accent transition-colors"
                            />
                        </div>
                    </div>

                    {/* Destination */}
                    <div>
                        <label className="font-display text-xs text-gray-500 tracking-widest block mb-1.5">
                            DESTINATION
                        </label>
                        <div className="relative">
                            <div className="absolute left-3 top-1/2 -translate-y-1/2
                              w-2 h-2 rounded-sm bg-accent" />
                            <input
                                value={destination}
                                onChange={e => setDestination(e.target.value)}
                                onKeyDown={e => e.key === 'Enter' && calculateRoute()}
                                placeholder="e.g. Anna Nagar, Chennai"
                                className="w-full bg-helmet-bg border border-helmet-border rounded-lg
                           pl-8 pr-3 py-2.5 text-sm text-white placeholder-gray-600
                           focus:outline-none focus:border-accent transition-colors"
                            />
                        </div>
                    </div>

                    {/* Button */}
                    <button
                        onClick={calculateRoute}
                        disabled={loading || !origin.trim() || !destination.trim()}
                        className="w-full py-3 rounded-lg font-display text-sm tracking-widest
                       transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                        style={{ background: '#E8FF47', color: '#0A0C10' }}
                    >
                        {loading ? 'CALCULATING...' : 'CALCULATE ROUTE'}
                    </button>

                    {/* Error */}
                    {error && (
                        <div className="p-3 rounded-lg border border-red-900 bg-red-950">
                            <p className="font-display text-xs text-red-400 mb-1">ERROR</p>
                            <p className="text-xs text-gray-400">{error}</p>
                        </div>
                    )}

                    {/* Route results */}
                    {route && (
                        <div className="space-y-3">

                            {/* Distance + time */}
                            <div className="grid grid-cols-2 gap-2">
                                <div className="bg-helmet-bg border border-helmet-border rounded-lg px-3 py-2.5">
                                    <p className="font-display text-xs text-gray-500 tracking-widest mb-1">DISTANCE</p>
                                    <p className="font-display text-sm text-white">
                                        {route.distance_m >= 1000
                                            ? `${(route.distance_m / 1000).toFixed(1)} km`
                                            : `${Math.round(route.distance_m)} m`}
                                    </p>
                                </div>
                                <div className="bg-helmet-bg border border-helmet-border rounded-lg px-3 py-2.5">
                                    <p className="font-display text-xs text-gray-500 tracking-widest mb-1">EST. TIME</p>
                                    <p className="font-display text-sm text-white">
                                        {route.duration_s >= 3600
                                            ? `${Math.floor(route.duration_s / 3600)}h ${Math.floor((route.duration_s % 3600) / 60)}m`
                                            : `${Math.floor(route.duration_s / 60)} min`}
                                    </p>
                                </div>
                            </div>

                            {/* Risk score */}
                            <div
                                className="rounded-lg border px-4 py-3"
                                style={{ background: riskColor + '0f', borderColor: riskColor + '40' }}
                            >
                                <div className="flex items-center justify-between mb-2">
                                    <span className="font-display text-xs text-gray-500 tracking-widest">ROUTE RISK</span>
                                    <span className="font-display text-sm font-medium" style={{ color: riskColor }}>
                                        {riskLabel}
                                    </span>
                                </div>
                                <div className="w-full h-1.5 bg-helmet-muted rounded-full overflow-hidden">
                                    <div
                                        className="h-full rounded-full transition-all duration-700"
                                        style={{ width: `${riskScore ?? 0}%`, background: riskColor }}
                                    />
                                </div>
                                <p className="font-display text-xs text-gray-600 mt-1.5">
                                    {nearCrashes.length} crash event{nearCrashes.length !== 1 ? 's' : ''} within 300m
                                </p>
                            </div>

                            {/* Nearby crashes */}
                            {nearCrashes.length > 0 && (
                                <div>
                                    <p className="font-display text-xs text-gray-500 tracking-widest mb-2">
                                        CRASHES NEARBY
                                    </p>
                                    <div className="space-y-1.5 max-h-[180px] overflow-y-auto">
                                        {nearCrashes.map(c => (
                                            <div
                                                key={c.id}
                                                className="flex items-center gap-2.5 px-3 py-2 rounded-lg
                                   bg-helmet-bg border border-helmet-border"
                                            >
                                                <div
                                                    className="w-2 h-2 rounded-full flex-shrink-0"
                                                    style={{ background: SEVERITY_COLOR[c.severity] || '#888' }}
                                                />
                                                <div className="min-w-0">
                                                    <p className="text-xs text-gray-300 truncate">
                                                        {c.rider_name || c.device_id}
                                                    </p>
                                                    <p className="font-display text-xs text-gray-600">
                                                        {c.severity} · {c.timestamp
                                                            ? new Date(c.timestamp).toLocaleDateString()
                                                            : '—'}
                                                    </p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Turn-by-turn directions */}
                            {route.directions?.length > 0 && (
                                <div>
                                    <p className="font-display text-xs text-gray-500 tracking-widest mb-2">
                                        DIRECTIONS
                                    </p>
                                    <ol className="space-y-1.5 max-h-[220px] overflow-y-auto">
                                        {route.directions.map((step, i) => (
                                            <li
                                                key={i}
                                                className="flex gap-2.5 px-3 py-2 rounded-lg
                                   bg-helmet-bg border border-helmet-border"
                                            >
                                                <span className="font-display text-xs text-gray-600 flex-shrink-0 mt-0.5">
                                                    {String(i + 1).padStart(2, '0')}
                                                </span>
                                                <span className="text-xs text-gray-300">{step}</span>
                                            </li>
                                        ))}
                                    </ol>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* ── Right: map ──────────────────────────────────────────────────── */}
            <div className="flex-1 min-w-0 relative bg-helmet-bg">
                <div ref={containerRef} className="w-full h-full" />

                {/* Hint overlay before first route */}
                {!route && !loading && (
                    <div className="absolute inset-0 flex items-center justify-center
                          pointer-events-none z-[999]">
                        <div className="bg-helmet-surface border border-helmet-border
                            rounded-xl px-6 py-4 text-center max-w-xs">
                            <p className="font-display text-xs text-accent tracking-widest mb-1">
                                ENTER A ROUTE
                            </p>
                            <p className="text-xs text-gray-500">
                                Type origin and destination to see the route and nearby crash history
                            </p>
                        </div>
                    </div>
                )}

                {/* Route summary chip on map */}
                {route && (
                    <div className="absolute top-3 left-3 z-[999]
                          bg-helmet-surface border border-helmet-border
                          rounded-lg px-3 py-2 flex items-center gap-3">
                        <div className="w-1.5 h-1.5 rounded-full bg-accent" />
                        <span className="font-display text-xs text-accent">ROUTE ACTIVE</span>
                        <span className="font-display text-xs text-gray-500">
                            {nearCrashes.length > 0
                                ? `${nearCrashes.length} CRASH${nearCrashes.length > 1 ? 'ES' : ''} NEARBY`
                                : 'NO CRASHES NEARBY'}
                        </span>
                    </div>
                )}
            </div>
        </div>
    )
}