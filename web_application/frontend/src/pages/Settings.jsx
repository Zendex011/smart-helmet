/**
 * Settings.jsx
 * ============
 * Place at: src/pages/Settings.jsx
 *
 * Lets the user manage up to 3 emergency contacts per helmet device.
 * Contacts are stored in the backend DB and notified on confirmed crash.
 */

import { useState, useCallback } from 'react'
import { useFetch } from '../services/api'
import axios from 'axios'

const DEVICE_ID = "HELMET_001"   // hardcode for now, make dynamic later

const RELATIONS = ["Mother", "Father", "Spouse", "Sibling", "Friend", "Other"]

const PRIORITY_LABELS = {
    1: "PRIMARY",
    2: "SECONDARY",
    3: "TERTIARY",
}

const PRIORITY_COLORS = {
    1: "#E8FF47",
    2: "#FF8C00",
    3: "#378ADD",
}

export default function Settings() {
    const [saving, setSaving] = useState(null)   // priority being saved
    const [deleting, setDeleting] = useState(null) // priority being deleted
    const [message, setMessage] = useState(null)   // { type: ok|error, text }

    // Load existing contacts
    const { data, loading, error, refetch } = useFetch(
        useCallback(async () => {
            const res = await axios.get(`/api/contacts/${DEVICE_ID}`)
            return res.data
        }, [])
    )

    const contacts = data?.contacts || []

    // Build slots array — always 3 slots, fill with existing or empty
    const slots = [1, 2, 3].map(p => ({
        priority: p,
        ...(contacts.find(c => c.priority === p) || {
            name: '', phone: '', relation: '',
        }),
    }))

    async function handleSave(priority, formData) {
        setSaving(priority)
        setMessage(null)
        try {
            await axios.post(`/api/contacts/${DEVICE_ID}`, {
                priority,
                name: formData.name,
                phone: formData.phone,
                relation: formData.relation,
            })
            setMessage({ type: 'ok', text: `Contact ${priority} saved successfully` })
            refetch()
        } catch (err) {
            setMessage({ type: 'error', text: err.response?.data?.error || err.message })
        } finally {
            setSaving(null)
        }
    }

    async function handleDelete(priority) {
        setDeleting(priority)
        setMessage(null)
        try {
            await axios.delete(`/api/contacts/${DEVICE_ID}/${priority}`)
            setMessage({ type: 'ok', text: `Contact ${priority} removed` })
            refetch()
        } catch (err) {
            setMessage({ type: 'error', text: err.message })
        } finally {
            setDeleting(null)
        }
    }

    return (
        <div className="max-w-2xl mx-auto px-5 py-8 space-y-6">

            {/* Header */}
            <div className="border-b border-helmet-border pb-5">
                <h1 className="font-display text-sm text-accent tracking-widest mb-1">
                    SETTINGS
                </h1>
                <p className="text-gray-400 text-sm">
                    Emergency contacts for <span className="font-display text-white">{DEVICE_ID}</span>.
                    When a crash is confirmed (not cancelled within 10 seconds),
                    these contacts will be notified in priority order.
                </p>
            </div>

            {/* How it works */}
            <div className="bg-helmet-surface border border-helmet-border rounded-xl p-4 space-y-2">
                <p className="font-display text-xs text-accent tracking-widest">HOW IT WORKS</p>
                <div className="grid grid-cols-4 gap-2 mt-2">
                    {[
                        { step: '01', text: 'Crash detected by IMU' },
                        { step: '02', text: '10s cancel window on helmet' },
                        { step: '03', text: 'No cancel → alert confirmed' },
                        { step: '04', text: 'Contacts notified in order' },
                    ].map(({ step, text }) => (
                        <div key={step} className="text-center">
                            <div className="font-display text-accent text-lg mb-1">{step}</div>
                            <p className="text-xs text-gray-500">{text}</p>
                        </div>
                    ))}
                </div>
            </div>

            {/* Status message */}
            {message && (
                <div
                    className="px-4 py-2.5 rounded-lg border font-display text-xs"
                    style={{
                        background: message.type === 'ok' ? '#0A1A0A' : '#1A0A0A',
                        borderColor: message.type === 'ok' ? '#22C55E40' : '#FF444440',
                        color: message.type === 'ok' ? '#22C55E' : '#FF4444',
                    }}
                >
                    {message.text}
                </div>
            )}

            {/* Loading */}
            {loading && (
                <div className="flex items-center gap-2 py-4">
                    <div className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
                    <span className="font-display text-xs text-gray-500 tracking-widest">LOADING CONTACTS...</span>
                </div>
            )}

            {/* Contact slots */}
            {!loading && slots.map(slot => (
                <ContactSlot
                    key={slot.priority}
                    slot={slot}
                    isSaving={saving === slot.priority}
                    isDeleting={deleting === slot.priority}
                    onSave={(formData) => handleSave(slot.priority, formData)}
                    onDelete={() => handleDelete(slot.priority)}
                />
            ))}

            {/* Test notification */}
            <div className="border-t border-helmet-border pt-5">
                <p className="font-display text-xs text-gray-500 tracking-widest mb-3">
                    TEST NOTIFICATION LIST
                </p>
                <button
                    onClick={async () => {
                        try {
                            const res = await axios.get(`/api/contacts/${DEVICE_ID}/notify-test`)
                            setMessage({ type: 'ok', text: res.data.message })
                        } catch (err) {
                            setMessage({
                                type: 'error',
                                text: err.response?.data?.error || 'No contacts set yet',
                            })
                        }
                    }}
                    className="font-display text-xs px-4 py-2 rounded-lg border
                     border-helmet-border text-gray-400
                     hover:border-accent hover:text-accent transition-colors"
                >
                    CHECK WHO GETS NOTIFIED
                </button>
            </div>
        </div>
    )
}


// ── Contact slot card ──────────────────────────────────────────────────────────

function ContactSlot({ slot, isSaving, isDeleting, onSave, onDelete }) {
    const color = PRIORITY_COLORS[slot.priority]
    const label = PRIORITY_LABELS[slot.priority]
    const hasData = !!slot.name

    const [name, setName] = useState(slot.name || '')
    const [phone, setPhone] = useState(slot.phone || '')
    const [relation, setRelation] = useState(slot.relation || '')
    const [editing, setEditing] = useState(!hasData)

    // Reset form when slot data changes (after save/delete)
    useState(() => {
        setName(slot.name || '')
        setPhone(slot.phone || '')
        setRelation(slot.relation || '')
        setEditing(!slot.name)
    }, [slot])

    function handleSubmit() {
        if (!name.trim() || !phone.trim()) return
        onSave({ name, phone, relation })
        setEditing(false)
    }

    return (
        <div
            className="rounded-xl border overflow-hidden"
            style={{ borderColor: color + '30', background: color + '05' }}
        >
            {/* Slot header */}
            <div
                className="flex items-center justify-between px-4 py-2.5 border-b"
                style={{ borderColor: color + '20' }}
            >
                <div className="flex items-center gap-2.5">
                    <div className="w-1.5 h-1.5 rounded-full" style={{ background: color }} />
                    <span className="font-display text-xs tracking-widest" style={{ color }}>
                        {label} CONTACT
                    </span>
                </div>
                {hasData && !editing && (
                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => setEditing(true)}
                            className="font-display text-xs text-gray-500 hover:text-gray-300
                         transition-colors px-2 py-0.5 rounded border border-helmet-border"
                        >
                            EDIT
                        </button>
                        <button
                            onClick={onDelete}
                            disabled={isDeleting}
                            className="font-display text-xs text-red-500 hover:text-red-400
                         transition-colors px-2 py-0.5 rounded border border-red-900
                         disabled:opacity-40"
                        >
                            {isDeleting ? '...' : 'REMOVE'}
                        </button>
                    </div>
                )}
            </div>

            <div className="px-4 py-4">
                {/* Saved view */}
                {hasData && !editing ? (
                    <div className="flex items-center gap-6">
                        <div>
                            <p className="font-display text-xs text-gray-500 tracking-widest mb-0.5">NAME</p>
                            <p className="text-white font-medium">{slot.name}</p>
                        </div>
                        <div>
                            <p className="font-display text-xs text-gray-500 tracking-widest mb-0.5">PHONE</p>
                            <p className="text-white font-medium">{slot.phone}</p>
                        </div>
                        {slot.relation && (
                            <div>
                                <p className="font-display text-xs text-gray-500 tracking-widest mb-0.5">RELATION</p>
                                <p className="text-white font-medium">{slot.relation}</p>
                            </div>
                        )}
                    </div>
                ) : (
                    /* Edit / add form */
                    <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="font-display text-xs text-gray-500 tracking-widest block mb-1.5">
                                    NAME *
                                </label>
                                <input
                                    value={name}
                                    onChange={e => setName(e.target.value)}
                                    placeholder="e.g. Ananya"
                                    className="w-full bg-helmet-bg border border-helmet-border rounded-lg
                             px-3 py-2 text-sm text-white placeholder-gray-600
                             focus:outline-none transition-colors"
                                    style={{ focusBorderColor: color }}
                                />
                            </div>
                            <div>
                                <label className="font-display text-xs text-gray-500 tracking-widest block mb-1.5">
                                    PHONE *
                                </label>
                                <input
                                    value={phone}
                                    onChange={e => setPhone(e.target.value)}
                                    placeholder="+91 99999 99999"
                                    className="w-full bg-helmet-bg border border-helmet-border rounded-lg
                             px-3 py-2 text-sm text-white placeholder-gray-600
                             focus:outline-none transition-colors"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="font-display text-xs text-gray-500 tracking-widest block mb-1.5">
                                RELATION
                            </label>
                            <div className="flex flex-wrap gap-2">
                                {RELATIONS.map(r => (
                                    <button
                                        key={r}
                                        onClick={() => setRelation(r)}
                                        className="font-display text-xs px-3 py-1 rounded-full border transition-colors"
                                        style={{
                                            background: relation === r ? color + '20' : 'transparent',
                                            borderColor: relation === r ? color : '#1E2128',
                                            color: relation === r ? color : '#6B7280',
                                        }}
                                    >
                                        {r}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="flex gap-2 pt-1">
                            <button
                                onClick={handleSubmit}
                                disabled={isSaving || !name.trim() || !phone.trim()}
                                className="font-display text-xs px-4 py-2 rounded-lg transition-colors
                           disabled:opacity-40 disabled:cursor-not-allowed"
                                style={{ background: color, color: '#0A0C10' }}
                            >
                                {isSaving ? 'SAVING...' : 'SAVE CONTACT'}
                            </button>
                            {hasData && (
                                <button
                                    onClick={() => setEditing(false)}
                                    className="font-display text-xs px-4 py-2 rounded-lg border
                             border-helmet-border text-gray-500
                             hover:text-gray-300 transition-colors"
                                >
                                    CANCEL
                                </button>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}