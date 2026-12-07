import { api } from './client.js'

// GET /api/friends → [{ id, name, username, photoUrl, sharedCities }]
export function getFriends(options) {
    return api.get('/api/friends', options)
}

// GET /api/friends/most-saved → place cards for the Home section
export function getMostSavedByFriends(options) {
    return api.get('/api/friends/most-saved', options)
}

// GET /api/friends/:id → friend profile, 404 if they aren't your friend
export function getFriend(friendId, options) {
    return api.get(`/api/friends/${encodeURIComponent(friendId)}`, options)
}

// Must match REQUEST_RESPONSES and REQUEST_DIRECTION in back-end/logic/friendRequest.js
export const FRIEND_REQUEST_RESPONSE = { ACCEPT: 'accept', DECLINE: 'decline' }
export const FRIEND_REQUEST_DIRECTION = { SENT: 'sent', RECEIVED: 'received' }

// GET /api/friends/requests → [{ id, from: { id, name, username, photoUrl }, createdAt }]
export function getFriendRequests(options) {
    return api.get('/api/friends/requests', options)
}

// POST /api/friends/requests → 201 with the request; 409 for a duplicate or an existing friend
export function sendFriendRequest(toUserId) {
    return api.post('/api/friends/requests', { toUserId })
}

// POST /api/friends/requests/:id/respond, response is a FRIEND_REQUEST_RESPONSE value
export function respondToFriendRequest(requestId, response) {
    return api.post(`/api/friends/requests/${encodeURIComponent(requestId)}/respond`, { response })
}