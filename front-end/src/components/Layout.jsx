import { Outlet } from 'react-router'
import BottomNav from './BottomNav'

export default function Layout() {
  return (
    // The bottom padding is the height of the tab bar plus the phone's safe area,
    // so the last bit of every page can still be scrolled above the bar.
    <div className="min-h-screen bg-white pb-[calc(5rem+env(safe-area-inset-bottom))]">
      <main className="mx-auto max-w-md">
        <Outlet />
      </main>
      <BottomNav />
    </div>
  )
}
