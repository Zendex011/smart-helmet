/**
 * MapView.jsx
 * ===========
 * Place at: src/components/MapView.jsx
 *
 * Props:
 *   events        — array of crash events from the DB (with lat/lon)
 *   riderPosition — { lat, lon } live GPS from WebSocket (optional)
 *   activeCrash   — single crash event to highlight + show services (optional)
 *   height        — CSS height string, default '100%'
 *   onEventClick  — callback(event) when a crash pin is clicked (optional)
 */

import { useEffect, useRef, useCallback } from 'react'
import L from 'leaflet'
import {
    MAP_CONFIG,
    createCrashIcon,
    createRiderIcon,
    createHospitalIcon,
    createPoliceIcon,
    buildCrashPopup,
    buildHospitalPopup,
    buildPolicePopup,
    eventsToMarkerData,
    isValidCoord,
} from '../services/mapService'

export default function MapView({
    events = [],
    riderPosition = null,
    activeCrash = null,
    height = '100%',
    onEventClick = null,
}) {
    const containerRef = useRef(null)
    const mapRef = useRef(null)          // Leaflet map instance
    const crashLayerRef = useRef(null)          // LayerGroup for crash pins
    const riderRef = useRef(null)          // Single rider marker
    const serviceRef = useRef(null)          // Hospital + police markers


    // ── Initialise map once ────────────────────────────────────────────────────
    useEffect(() => {
        if (mapRef.current || !containerRef.current) return

        const map = L.map(containerRef.current, {
            center: MAP_CONFIG.defaultCenter,
            zoom: MAP_CONFIG.defaultZoom,
            zoomControl: true,
            attributionControl: false,
        })

        L.tileLayer(MAP_CONFIG.tileUrl, {
            attribution: MAP_CONFIG.tileAttribution,
            maxZoom: 19,
        }).addTo(map)

        // Minimal attribution tucked in corner
        L.control.attribution({ position: 'bottomright', prefix: false })
            .addAttribution('© OSM')
            .addTo(map)

        crashLayerRef.current = L.layerGroup().addTo(map)
        serviceRef.current = L.layerGroup().addTo(map)
        mapRef.current = map

        return () => {
            map.remove()
            mapRef.current = null
        }
    }, [])


    // ── Render crash event pins ────────────────────────────────────────────────
    useEffect(() => {
        const layer = crashLayerRef.current
        const map = mapRef.current
        if (!layer || !map) return

        layer.clearLayers()

        const validEvents = eventsToMarkerData(events)

        validEvents.forEach((event) => {
            const icon = createCrashIcon(event.severity)
            const marker = L.marker([event.latitude, event.longitude], { icon })

            marker.bindPopup(buildCrashPopup(event), {
                maxWidth: 240,
                className: 'helmet-popup',
            })

            if (onEventClick) {
                marker.on('click', () => onEventClick(event))
            }

            // Pulse ring for HIGH severity
            if (event.severity === 'HIGH') {
                L.circle([event.latitude, event.longitude], {
                    radius: 40,
                    color: '#FF4444',
                    fillColor: '#FF4444',
                    fillOpacity: 0.08,
                    weight: 1,
                    dashArray: '4 4',
                }).addTo(layer)
            }

            marker.addTo(layer)
        })
    }, [events, onEventClick])


    // ── Render rider position ──────────────────────────────────────────────────
    useEffect(() => {
        const map = mapRef.current
        if (!map) return

        if (!riderPosition || !isValidCoord(riderPosition.lat, riderPosition.lon)) {
            if (riderRef.current) {
                riderRef.current.remove()
                riderRef.current = null
            }
            return
        }

        const latlng = [riderPosition.lat, riderPosition.lon]

        if (riderRef.current) {
            riderRef.current.setLatLng(latlng)
        } else {
            riderRef.current = L.marker(latlng, { icon: createRiderIcon(), zIndexOffset: 1000 })
                .bindPopup('<div style="font-family:\'DM Mono\',monospace;font-size:11px;color:#E8FF47">RIDER — LIVE</div>')
                .addTo(map)
        }
    }, [riderPosition])


    // ── Render hospital + police for active crash ─────────────────────────────
    useEffect(() => {
        const layer = serviceRef.current
        const map = mapRef.current
        if (!layer || !map) return

        layer.clearLayers()

        if (!activeCrash) return

        // Pan to crash location
        if (isValidCoord(activeCrash.latitude, activeCrash.longitude)) {
            map.flyTo([activeCrash.latitude, activeCrash.longitude], 15, {
                duration: 1.2,
                easeLinearity: 0.25,
            })
        }

        // Hospital marker
        if (
            activeCrash.hospital_lat &&
            activeCrash.hospital_lon &&
            isValidCoord(activeCrash.hospital_lat, activeCrash.hospital_lon)
        ) {
            L.marker(
                [activeCrash.hospital_lat, activeCrash.hospital_lon],
                { icon: createHospitalIcon(), zIndexOffset: 500 }
            )
                .bindPopup(buildHospitalPopup(activeCrash.nearest_hospital || 'Nearest Hospital'))
                .addTo(layer)
        }

        // Police marker
        if (
            activeCrash.police_lat &&
            activeCrash.police_lon &&
            isValidCoord(activeCrash.police_lat, activeCrash.police_lon)
        ) {
            L.marker(
                [activeCrash.police_lat, activeCrash.police_lon],
                { icon: createPoliceIcon(), zIndexOffset: 500 }
            )
                .bindPopup(buildPolicePopup(activeCrash.nearest_police || 'Nearest Police'))
                .addTo(layer)
        }

        // Draw line from crash to hospital if both coords available
        if (
            isValidCoord(activeCrash.latitude, activeCrash.longitude) &&
            activeCrash.hospital_lat && activeCrash.hospital_lon
        ) {
            L.polyline(
                [
                    [activeCrash.latitude, activeCrash.longitude],
                    [activeCrash.hospital_lat, activeCrash.hospital_lon],
                ],
                { color: '#378ADD', weight: 1.5, dashArray: '6 4', opacity: 0.6 }
            ).addTo(layer)
        }
    }, [activeCrash])


    // ── Fit map to all crash markers ───────────────────────────────────────────
    const fitToCrashes = useCallback(() => {
        const map = mapRef.current
        if (!map) return
        const valid = eventsToMarkerData(events)
        if (valid.length === 0) return
        const bounds = L.latLngBounds(valid.map(e => [e.latitude, e.longitude]))
        map.fitBounds(bounds, { padding: [40, 40] })
    }, [events])


    return (
        <div className="relative w-full" style={{ height }}>
            {/* Map container */}
            <div ref={containerRef} className="w-full h-full rounded-lg overflow-hidden" />

            {/* Legend overlay */}
            <div className="absolute bottom-4 left-4 z-[1000] flex flex-col gap-1.5
                      bg-helmet-surface border border-helmet-border
                      rounded-lg px-3 py-2.5">
                <span className="font-display text-xs text-gray-500 tracking-widest mb-0.5">LEGEND</span>
                {[
                    { label: 'HIGH', color: '#FF4444' },
                    { label: 'MEDIUM', color: '#FF8C00' },
                    { label: 'LOW', color: '#22C55E' },
                    { label: 'RIDER', color: '#E8FF47' },
                    { label: 'HOSPITAL', color: '#378ADD' },
                    { label: 'POLICE', color: '#7F77DD' },
                ].map(({ label, color }) => (
                    <div key={label} className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: color }} />
                        <span className="font-display text-xs" style={{ color }}>{label}</span>
                    </div>
                ))}
            </div>

            {/* Fit-to-crashes button */}
            {events.length > 0 && (
                <button
                    onClick={fitToCrashes}
                    className="absolute top-4 right-4 z-[1000]
                     font-display text-xs text-accent border border-accent
                     px-3 py-1.5 rounded bg-helmet-surface
                     hover:bg-accent hover:text-helmet-bg transition-colors"
                >
                    FIT ALL
                </button>
            )}

            {/* Empty state */}
            {events.length === 0 && !riderPosition && (
                <div className="absolute inset-0 flex items-center justify-center
                        pointer-events-none z-[999]">
                    <div className="bg-helmet-surface border border-helmet-border
                          rounded-lg px-5 py-3 text-center">
                        <p className="font-display text-xs text-gray-500 tracking-widest">NO EVENTS TO DISPLAY</p>
                    </div>
                </div>
            )}
        </div>
    )
}