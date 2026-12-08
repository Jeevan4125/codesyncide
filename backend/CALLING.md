# Collaboration voice and video calls

C2X uses LiveKit Cloud as the WebRTC SFU. The collaboration API issues a
short-lived LiveKit token only after confirming that the authenticated account
is an active member of the requested room. The token can join only that room,
subscribe to tracks, and publish microphone and camera tracks. The LiveKit API
secret is used only by the backend.

## Backend configuration

Set these variables in the backend deployment environment, or in the local
backend `.env` file:

```text
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=your-livekit-api-key
LIVEKIT_API_SECRET=your-livekit-api-secret
```

The same variable names are listed in `.env.example`. Do not add the API secret
to renderer/Vite environment variables or commit real credentials.

Enable the LiveKit Cloud TURN service for the project to support restrictive
NATs and firewalls. LiveKit supplies ICE and TURN configuration to its clients;
the application does not embed static TURN credentials. Deploy the application
and API over HTTPS/WSS so browsers permit media-device access and secure WebRTC.

## Call behavior and access

- Joining a collaboration room does not join a call or request media access.
- The call begins muted, with the camera off. Each device is requested only
  when its control is explicitly enabled.
- Leaving a call is separate from leaving the collaboration room.
- Leaving or being removed from a room also removes the participant from its
  LiveKit room when they are connected.
- Call-token requests require an authenticated, active room member. Guests
  cannot currently receive call tokens.
- LiveKit connection/reconnection, track subscription, participant state,
  device selection, playback restrictions, and connection quality are handled
  by the LiveKit client SDK.

## Shared workspace storage

The collaboration API creates the room-scoped `collaboration_shared_files`,
`collaboration_documents`, and `collaboration_workspace_state` PostgreSQL tables
at backend startup. No manual migration is required. The room owner imports the
current project from the Collaboration sidebar; only text files and folders are
stored. Imports are limited to 5,000 entries and 8 MiB total text, and each
shared file is limited to 1 MiB. Common dependency/build folders and credential
files are excluded by the desktop importer.

Shared document changes use incremental Yjs updates over the existing
authenticated Socket.IO connection and are persisted in PostgreSQL. Opening a
shared file restores its saved Yjs document state. Active shared-file selection
is also persisted per room and relayed to connected room members. File
operations are restricted by the server to owners and editors; viewers can
read shared files but cannot modify them.

For development, install dependencies from the repository root and backend
directory, then start the backend and renderer using the existing project
scripts:

```text
npm install
cd backend
npm install
npm run dev
```

The backend must be configured with the existing PostgreSQL connection
variables and authenticated API/socket deployment. The LiveKit variables
above are needed only for calls; shared file synchronization does not use
LiveKit.

## Verification

Build and type checks do not verify a deployed LiveKit project. Before
production rollout, configure the Cloud credentials and TURN service, then
test microphone, camera, mute/unmute, late joins, room isolation, and removal
with multiple authenticated clients on separate networks.
