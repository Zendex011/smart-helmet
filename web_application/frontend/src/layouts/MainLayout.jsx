import { Outlet } from 'react-router-dom'
import Navbar from '../components/Navbar'
import EmergencyPanel from '../components/EmergencyPanel'
import { useEffect, useState } from 'react'
import { socket } from '../services/socket'

export default function MainLayout() {
    const [activeCrash, setActiveCrash] = useState(null)

    useEffect(() => {
        function onCrashAlert(data) {
            console.log('[MainLayout] crash_alert received:', data)
            setActiveCrash(data)
        }
        socket.on('crash_alert', onCrashAlert)
        return () => socket.off('crash_alert', onCrashAlert)
    }, [])

    return (
        <div className="flex flex-col h-full min-h-screen">
            <Navbar />
            <main className="flex-1 overflow-auto">
                <Outlet />
            </main>
            {activeCrash && (
                <EmergencyPanel
                    crash={activeCrash}
                    onClose={() => setActiveCrash(null)}
                />
            )}
        </div>
    )
}