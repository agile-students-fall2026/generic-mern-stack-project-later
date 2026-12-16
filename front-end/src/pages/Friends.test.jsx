import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import Friends from './Friends'

const ana = { id: 'u_ana', name: 'Ana Diaz', username: 'ana', photoUrl: '' }
const ben = { id: 'u_ben', name: 'Ben Ito', username: 'ben', photoUrl: '' }
const json = (value, status = 200) => new Response(JSON.stringify(value), { status })

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

// routes: { 'GET /api/friends': ({ body }) => Response, ... }
function mount(routes) {
    vi.stubGlobal('fetch', vi.fn(async (url, options) => {
        const key = `${options.method} ${new URL(url).pathname}`
        if (!routes[key]) throw new Error('Unexpected route: ' + key)
        return routes[key]({ body: options.body && JSON.parse(options.body) })
    }))
    render(<RouterProvider router={createMemoryRouter(
        [{ path: '/friends', element: <Friends /> }],
        { initialEntries: ['/friends'] },
    )} />)
}

it('accepts an incoming request and shows the new friend', async () => {
    let friends = []
    let requests = [{ id: 'r_1', from: ana, createdAt: '2026-12-01T00:00:00Z' }]
    mount({
        'GET /api/friends': () => json(friends),
        'GET /api/friends/requests': () => json(requests),
        'POST /api/friends/requests/r_1/respond': ({ body }) => {
            expect(body).toEqual({ response: 'accept' })
            friends = [{ ...ana, sharedCities: [] }]
            requests = []
            return json({ id: 'r_1', status: 'accepted' })
        },
    })

    fireEvent.click(await screen.findByRole('button', { name: 'Accept @ana' }))
    expect(await screen.findByText('You and Ana Diaz are now friends.')).toBeTruthy()
    expect(await screen.findByRole('link', { name: /Ana Diaz/ })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Friend requests' })).toBeNull()
})

it('declines a request without adding a friend', async () => {
    mount({
        'GET /api/friends': () => json([]),
        'GET /api/friends/requests': () => json([{ id: 'r_1', from: ana, createdAt: '2026-12-01T00:00:00Z' }]),
        'POST /api/friends/requests/r_1/respond': ({ body }) => {
            expect(body).toEqual({ response: 'decline' })
            return json({ id: 'r_1', status: 'declined' })
        },
    })

    fireEvent.click(await screen.findByRole('button', { name: 'Decline @ana' }))
    expect(await screen.findByText("Declined @ana's request.")).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Accept @ana' })).toBeNull()
    expect(screen.getByText("You haven't added any friends yet.")).toBeTruthy()
})

it('sends a request from search and shows it as requested', async () => {
    mount({
        'GET /api/friends': () => json([]),
        'GET /api/friends/requests': () => json([]),
        'GET /api/users/search': () => json([
            { ...ana, pendingRequest: null },
            { ...ben, pendingRequest: { id: 'r_2', direction: 'received' } },
        ]),
        'POST /api/friends/requests': ({ body }) => {
            expect(body).toEqual({ toUserId: ana.id })
            return json({ id: 'r_3' }, 201)
        },
    })

    fireEvent.change(screen.getByPlaceholderText('Find by @username'), { target: { value: 'a' } })
    expect(await screen.findByRole('button', { name: 'Accept @ben' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Add @ana' }))
    expect((await screen.findByRole('button', { name: 'Requested' })).disabled).toBe(true)
    expect(screen.getByText('Friend request sent to @ana.')).toBeTruthy()
})

it('shows the server error when sending fails and keeps Add available', async () => {
    mount({
        'GET /api/friends': () => json([]),
        'GET /api/friends/requests': () => json([]),
        'GET /api/users/search': () => json([{ ...ana, pendingRequest: null }]),
        'POST /api/friends/requests': () => json({ error: 'Request already sent.' }, 409),
    })

    fireEvent.change(screen.getByPlaceholderText('Find by @username'), { target: { value: 'ana' } })
    fireEvent.click(await screen.findByRole('button', { name: 'Add @ana' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Request already sent.')
    expect(screen.getByRole('button', { name: 'Add @ana' }).disabled).toBe(false)
})


it('shows one clear message when the back-end is down, then reloads everything', async () => {
    let down = true
    const reply = (value) => () => (down ? new Response('<html>502 Bad Gateway</html>', { status: 502 }) : json(value))
    mount({
        'GET /api/friends': reply([{ ...ben, sharedCities: [] }]),
        'GET /api/friends/requests': reply([{ id: 'r_1', from: ana, createdAt: '2026-12-01T00:00:00Z' }]),
    })

    expect(screen.getByRole('status').textContent).toBe('Loading friends…')
    expect((await screen.findByRole('alert')).textContent).toContain("Can't reach the server")
    expect(screen.getAllByRole('alert')).toHaveLength(1)

    down = false
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('link', { name: /Ben Ito/ })).toBeTruthy()
    expect(await screen.findByRole('button', { name: 'Accept @ana' })).toBeTruthy()
})