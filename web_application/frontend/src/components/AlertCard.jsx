/**
 * AlertCard.jsx
 * =============
 * Place at: src/components/AlertCard.jsx
 *
 * Displays a single crash event as a card in the Dashboard list.
 *
 * Props:
 *   event        — crash event object from the DB
 *   onResolve    — callback(id, status) when action button clicked
 *   onMapFocus   — callback(event) to pan the map to this crash
 *   isNew        — boolean, true if arrived via WebSocket this session
 */

import { useState } from 'react'
import { formatDistanceToNow } from 'date-fns'
import { crashApi } from '../services/api'

const SEVERITY = {
    HIGH: { color: '#FF4444', bg: '#1A0A0A', border: '#FF444440', label: 'HIGH' },
    MEDIUM: { color: '#FF8C00', bg: '#1A1000', border: '#FF8C0040', label: 'MED' },
    LOW: { color: '#22C55E', bg: '#0A1A0A', border: '#22C55E40', label: 'LOW' },
}

const STATUS = {
    PENDING: { color: '#FF8C00', label: 'PENDING' },
    ALERTED: { color: '#E8FF47', label: 'ALERTED' },
    RESOLVED: { color: '#22C55E', label: 'RESOLVED' },
    FALSE_ALARM: { color: '#888780', label: 'FALSE ALARM' },
}

export default function AlertCard({ event, onResolve, onMapFocus, isNew = false }) {
    const [status, setStatus] = useState(event.status)
    const [resolving, setResolving] = useState(false)

    const sev = SEVERITY[event.severity] || SEVERITY.LOW
    const stat = STATUS[status] || STATUS.PENDING
    const isDone = status === 'RESOLVED' || status === 'FALSE_ALARM'

    const timeAgo = event.timestamp
        ? formatDistanceToNow(new Date(event.timestamp), { addSuffix: true })
        : 'Unknown time'

    async function handleAction(newStatus) {
        if (resolving || isDone) return
        setResolving(true)
        try {
            await crashApi.resolveEvent(event.id, newStatus)
            setStatus(newStatus)
            onResolve?.(event.id, newStatus)
        } catch (err) {
            console.error('[AlertCard] resolve error:', err)
        } finally {
            setResolving(false)
        }
    }

    return (
        <div
            className="relative rounded-xl border overflow-hidden transition-opacity"
            style={{
                background: sev.bg,
                borderColor: isNew ? sev.color : sev.border,
                opacity: isDone ? 0.55 : 1,
            }}
        >
            {/* NEW badge — only for events that arrived live this session */}
            {isNew && (
                <div
                    className="absolute top-0 right-0 font-display text-xs px-2 py-0.5
                     rounded-bl-lg"
                    style={{ background: sev.color, color: '#0A0C10' }}
                >
                    NEW
                </div>
            )}

            {/* Left severity stripe */}
            <div
                className="absolute left-0 top-0 bottom-0 w-0.5"
                style={{ background: sev.color }}
            />

            <div className="pl-4 pr-4 pt-3 pb-3 space-y-3">

                {/* Row 1: severity + rider + time */}
                <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                        {/* Severity badge */}
                        <span
                            className="font-display text-xs px-2 py-0.5 rounded flex-shrink-0"
                            style={{
                                color: sev.color,
                                background: sev.color + '20',
                                border: `1px solid ${sev.color}50`,
                            }}
                        >
                            {sev.label}
                        </span>

                        {/* Rider name */}
                        <span className="text-white font-medium text-sm truncate">
                            {event.rider_name || event.device_id || 'Unknown Rider'}
                        </span>
                    </div>

                    {/* Status pill */}
                    <span
                        className="font-display text-xs flex-shrink-0 px-2 py-0.5 rounded"
                        style={{
                            color: stat.color,
                            background: stat.color + '15',
                        }}
                    >
                        {stat.label}
                    </span>
                </div>

                {/* Row 2: meta info */}
                <div className="flex items-center gap-4 flex-wrap">
                    <MetaItem label="TIME" value={timeAgo} />
                    <MetaItem
                        label="CONFIDENCE"
                        value={event.ml_confidence
                            ? `${(event.ml_confidence * 100).toFixed(0)}%`
                            : '—'}
                        highlight={event.ml_confidence >= 0.85}
                    />
                    <MetaItem
                        label="SPEED"
                        value={event.speed_kmh
                            ? `${Number(event.speed_kmh).toFixed(0)} km/h`
                            : '—'}
                    />
                    {event.nearest_hospital && (
                        <MetaItem label="HOSPITAL" value={event.nearest_hospital} color="#378ADD" />
                    )}
                </div>

                {/* Row 3: GPS + actions */}
                <div className="flex items-center justify-between gap-3">
                    {/* GPS coordinates */}
                    <span className="font-display text-xs text-gray-600">
                        {event.latitude && event.longitude
                            ? `${Number(event.latitude).toFixed(5)}, ${Number(event.longitude).toFixed(5)}`
                            : 'NO GPS'}
                    </span>

                    {/* Action buttons */}
                    <div className="flex items-center gap-2 flex-shrink-0">
                        {/* Map focus */}
                        {event.latitude && event.longitude && onMapFocus && (
                            <button
                                onClick={() => onMapFocus(event)}
                                className="font-display text-xs text-gray-500 hover:text-accent
                           transition-colors px-2 py-1 rounded
                           border border-helmet-border hover:border-accent"
                            >
                                MAP
                            </button>
                        )}

                        {/* Resolve / false alarm — hidden when done */}
                        {!isDone && (
                            <>
                                <button
                                    onClick={() => handleAction('RESOLVED')}
                                    disabled={resolving}
                                    className="font-display text-xs px-2 py-1 rounded border
                             transition-colors disabled:opacity-40"
                                    style={{
                                        color: sev.color,
                                        borderColor: sev.color + '60',
                                    }}
                                    onMouseEnter={e => e.currentTarget.style.background = sev.color + '20'}
                                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                                >
                                    {resolving ? '...' : 'RESOLVE'}
                                </button>
                                <button
                                    onClick={() => handleAction('FALSE_ALARM')}
                                    disabled={resolving}
                                    className="font-display text-xs px-2 py-1 rounded
                             border border-helmet-border text-gray-500
                             hover:text-gray-300 hover:border-gray-600
                             transition-colors disabled:opacity-40"
                                >
                                    FALSE
                                </button>
                            </>
                        )}
                    </div>
                </div>
            </div>
        </div>
    )
}

function MetaItem({ label, value, highlight = false, color }) {
    return (
        <div className="flex items-center gap-1.5">
            <span className="font-display text-xs text-gray-600">{label}</span>
            <span
                className="font-display text-xs"
                style={{ color: color || (highlight ? '#E8FF47' : '#9CA3AF') }}
            >
                {value}
            </span>
        </div>
    )
}