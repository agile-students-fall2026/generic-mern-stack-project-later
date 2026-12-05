import { NavLink } from 'react-router'

// The icons are drawn right here so we don't need an icon library.
// They use currentColor, so whatever color the tab has, the icon gets too.
function Icon({ children, strokeWidth = 1.75 }) {
  return (
    <svg
      className="size-6"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

const tabs = [
  {
    to: '/',
    label: 'Home',
    icon: (
      <Icon>
        <path d="M3 10.5 12 3l9 7.5" />
        <path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" />
      </Icon>
    ),
  },
  {
    to: '/map',
    label: 'Map',
    icon: (
      <Icon>
        <path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20Z" />
        <path d="M9 4v13.5" />
        <path d="M15 6.5V20" />
      </Icon>
    ),
  },
  {
    to: '/create',
    label: 'Create',
    icon: (
      <Icon strokeWidth={2.25}>
        <path d="M12 5v14M5 12h14" />
      </Icon>
    ),
  },
  {
    to: '/friends',
    label: 'Friends',
    icon: (
      <Icon>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5" />
        <path d="M16 4.7a3.5 3.5 0 0 1 0 6.6" />
        <path d="M18 13.8c2.2.9 3.5 3 3.5 6.2" />
      </Icon>
    ),
  },
  {
    to: '/profile',
    label: 'Profile',
    icon: (
      <Icon>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8" />
      </Icon>
    ),
  },
]

const focusRing =
  'focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-brand'

export default function BottomNav() {
  return (
    // The soft shadow (shadow-nav, from index.css) replaces the old black top border.
    // The bottom padding keeps the tabs above the home bar on phones that have one.
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 bg-surface pb-[env(safe-area-inset-bottom)] shadow-nav"
    >
      <ul className="mx-auto flex max-w-md items-center justify-around px-2 py-2">
        {tabs.map((tab) => (
          <li key={tab.to}>
            {tab.to === '/create' ? (
              // Create is the main action, so it gets the raised round button from the Figma.
              // It has no visible label there, so the text is only for screen readers.
              <NavLink
                to={tab.to}
                className={({ isActive }) =>
                  `flex size-14 -translate-y-3 items-center justify-center rounded-pill text-white shadow-button ring-4 ring-surface transition-colors ${
                    isActive ? 'bg-brand-dark' : 'bg-brand hover:bg-brand-dark'
                  } ${focusRing}`
                }
              >
                {tab.icon}
                <span className="sr-only">{tab.label}</span>
              </NavLink>
            ) : (
              <NavLink
                to={tab.to}
                // "end" so Home is only active on exactly "/" and not on every page
                end={tab.to === '/'}
                className={({ isActive }) =>
                  `flex min-w-14 flex-col items-center gap-0.5 rounded-button px-2 py-1 text-xs transition-colors ${
                    isActive ? 'font-semibold text-brand' : 'font-medium text-muted hover:text-ink'
                  } ${focusRing}`
                }
              >
                {tab.icon}
                <span>{tab.label}</span>
              </NavLink>
            )}
          </li>
        ))}
      </ul>
    </nav>
  )
}
