# API Routes

All API routes require better-auth authentication and use `auth.api.getSession()` with request headers.

## Naming Convention

- **Singular routes** (`/api/food`, `/api/place`, `/api/speaker`, etc.): Handle CRUD operations (GET, POST, DELETE)
- **Plural routes** (`/api/foods`, `/api/places`, `/api/speakers`, etc.): Handle list retrieval (GET only)

## Auth Pattern

All routes require better-auth authentication.

```ts
import { auth } from '@/lib/auth'

const session = await auth.api.getSession({ headers: req.headers })
if (!session) {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
}
```


## Query Params Conventions

- Singular routes: `?id=<ID>` for GET/DELETE, POST without id creates new item
- Plural routes: `?speakerId=<ID>` for filtering cards by speaker

---

## Endpoints

### GET /api/speakers

**List all speakers for authenticated user**

**Auth:** Required (Better Auth userId)

**Response:** `Speaker[]`

**Status Codes:**
- `200` — Success
- `401` — Unauthorized
- `500` — Internal server error

**Behavior:**
- Returns speakers where user is `parentId` OR in `villagerIds`
- Filters out speakers with `isArchived === true`
- **Auto-creates default speaker** if none exist: `{ name: 'Default', parentId: user.userId }`
- **Side effect:** Registers user with external analytics service (POST to `https://harryt.dev/api/user`) with email and `usesApps: ['voicebridge']`

**Example Response:**

```json
[
  {
    "_id": "507f1f77bcf86cd799439011",
    "name": "Default",
    "parentId": "user_123abc",
    "villagerIds": ["user_456def"],
    "lastUpdatedBy": "user_123abc",
    "updatedAt": "2026-06-29T10:30:00Z",
    "isArchived": false
  }
]
```

---

### GET /api/speaker?id=<id>

**Fetch a specific speaker**

**Auth:** Required

**Query Params:**
- `id` (required): Speaker ID as string

**Response:** `Speaker`

**Status Codes:**
- `200` — Success
- `400` — Missing ID
- `401` — Unauthorized
- `404` — Speaker not found or unauthorized
- `500` — Internal server error

**Auth Check:**
- User must be `parentId` OR in `villagerIds`


**Example Response:**

```json
{
  "_id": "507f1f77bcf86cd799439011",
  "name": "Emma",
  "parentId": "user_123abc",
  "villagerIds": ["user_456def"],
  "lastUpdatedBy": "user_123abc",
  "updatedAt": "2026-06-29T10:30:00Z",
  "isArchived": false
}
```

---

### POST /api/speaker

**Create or update a speaker**

**Auth:** Required

**Query Params:**
- `id` (optional): Speaker ID. If provided, updates existing speaker; if omitted, creates new.

**Request Body:**

```json
{
  "name": "Emma",
  "villagerIds": ["user_456def"]
}
```

**Response:**

```json
{
  "success": true,
  "updatedCount": 1,
  "updatedSpeaker": {
    "_id": "507f1f77bcf86cd799439011",
    "name": "Emma",
    "parentId": "user_123abc",
    "villagerIds": ["user_456def"],
    "lastUpdatedBy": "user_123abc",
    "updatedAt": "2026-06-29T10:30:00Z"
  }
}
```

**Status Codes:**
- `200` — Success
- `401` — Unauthorized
- `500` — Internal server error

**Behavior:**
- **Create (no id):** Inserts new speaker with `parentId = user.userId`, adds runtime fields
- **Update (with id):** Updates existing speaker, preserves `parentId`, updates runtime fields
- Adds `lastUpdatedBy` and `updatedAt` fields


---

### DELETE /api/speaker?id=<id>

**Soft or hard delete a speaker**

**Auth:** Required

**Query Params:**
- `id` (required): Speaker ID

**Response:**

```json
{
  "success": true,
  "deletedCount": 1
}
```

**Status Codes:**
- `200` — Success
- `400` — Missing ID
- `401` — Unauthorized
- `404` — Speaker not found
- `500` — Internal server error

**Behavior:**
- A parent or villager can delete a speaker. A physical delete also removes its cards, phrases and preferences.

---

### POST /api/speaker/activate

**Add user to speaker's villagerIds (collaborator)**

**Auth:** Required

**Request Body:**

```json
{
  "speakerId": "507f1f77bcf86cd799439011"
}
```

**Response:**

```json
{
  "acknowledged": true,
  "modifiedCount": 1,
  "matchedCount": 1
}
```

**Status Codes:**
- `200` — Success
- `401` — Unauthorized
- `404` — Speaker not found
- `500` — Internal server error

**Behavior:**
- Atomically adds the session user ID to speaker's `villagerIds` array
- Prevents duplicates (idempotent)

---

### GET /api/foods?speakerId=<id>

**List all foods for a speaker**

**Auth:** Required

**Query Params:**
- `speakerId` (required): Speaker ID

**Response:** `Food[]`

**Status Codes:**
- `200` — Success
- `401` — Unauthorized
- `500` — Internal server error

**Behavior:**
- Filters foods by `speakerId`
- Returns 404 if the speaker access check fails

**Example Response:**

```json
[
  {
    "_id": "507f191e810c19729de860ea",
    "name": "Apple",
    "speakerId": "507f1f77bcf86cd799439011",
    "imageUrl": "https://example.com/apple.jpg",
    "description": "Red apple",
    "dictationUrl": "https://example.com/apple.mp3",
    "userId": "user_123abc",
    "lastUpdatedBy": "user_123abc",
    "updatedAt": "2026-06-29T10:30:00Z"
  }
]
```

---

### GET|POST|DELETE /api/food?id=<id>

**Get, create, or delete a food item**

**Auth:** Required

**Query Params:**
- `id` (required for GET/DELETE): Food ID
- `id` (optional for POST): If provided, updates; if omitted, creates

**GET Response:** `Food`

**POST Request Body:**

```json
{
  "name": "Apple",
  "speakerId": "507f1f77bcf86cd799439011",
  "imageUrl": "https://example.com/apple.jpg",
  "description": "Red apple",
  "imageBase64": "data:image/jpeg;base64,/9j/4AAQSkZJRg..."
}
```

**POST Response:**

```json
{
  "success": true,
  "updatedItem": {
    "_id": "507f191e810c19729de860ea",
    "name": "Apple",
    "speakerId": "507f1f77bcf86cd799439011",
    "imageUrl": "https://example.com/apple.jpg",
    "userId": "user_123abc",
    "lastUpdatedBy": "user_123abc",
    "updatedAt": "2026-06-29T10:30:00Z"
  }
}
```

**DELETE Response:**

```json
{
  "success": true,
  "deletedCount": 1
}
```

**Status Codes:**
- `200` — Success
- `400` — Missing ID (GET/DELETE)
- `401` — Unauthorized
- `404` — Item not found (GET only)
- `500` — Internal server error


---

### GET /api/places?speakerId=<id>

**List all places for a speaker**

**Auth:** Required

**Query Params:**
- `speakerId` (required): Speaker ID

**Response:** `Place[]`

**Behavior:** Identical to `/api/foods?speakerId=<id>`, filters by `speakerId`

---

### GET|POST|DELETE /api/place?id=<id>

**Get, create, or delete a place**

**Auth:** Required

**Query Params:** Same as `/api/food`

**GET Response:** `Place`

**POST Request Body:**

```json
{
  "name": "Park",
  "speakerId": "507f1f77bcf86cd799439011",
  "address": "123 Main St",
  "description": "Local park",
  "imageUrl": "https://example.com/park.jpg",
  "imageBase64": "data:image/jpeg;base64,..."
}
```

**POST Response:**

```json
{
  "success": true,
  "updatedCount": 1,
  "updatedPlace": {
    "_id": "507f191e810c19729de860ea",
    "name": "Park",
    "speakerId": "507f1f77bcf86cd799439011",
    "address": "123 Main St",
    "userId": "user_123abc",
    "lastUpdatedBy": "user_123abc",
    "updatedAt": "2026-06-29T10:30:00Z"
  }
}
```


**Response Field Naming Quirk:** Uses `updatedPlace` instead of `updatedItem` (inconsistent with generic handler).

---

### GET /api/activities?speakerId=<id>

**List all activities for a speaker**

**Auth:** Required

**Response:** `Activity[]` (generic structure with name, speakerId, etc.)

**Behavior:** Identical to foods/places

---

### GET|POST|DELETE /api/activity?id=<id>

**Get, create, or delete an activity**

**Auth:** Required

**Request Body Example:**

```json
{
  "name": "Reading",
  "speakerId": "507f1f77bcf86cd799439011",
  "description": "Reading activity"
}
```

**Response Example (POST):**

```json
{
  "success": true,
  "updatedItem": {
    "_id": "507f191e810c19729de860ea",
    "name": "Reading",
    "speakerId": "507f1f77bcf86cd799439011",
    "userId": "user_123abc",
    "lastUpdatedBy": "user_123abc",
    "updatedAt": "2026-06-29T10:30:00Z"
  }
}
```

---

### GET /api/villagers?speakerId=<id>

**List all villagers for a speaker**

**Auth:** Required

**Response:** `Villager[]`

**Behavior:** Identical to activities

---

### GET|POST|DELETE /api/villager?id=<id>

**Get, create, or delete a villager**

**Auth:** Required

**Request Body Example:**

```json
{
  "name": "Teacher",
  "speakerId": "507f1f77bcf86cd799439011",
  "description": "School teacher"
}
```

**Response:** Uses generic `updatedItem` field

---

### GET /api/vocabWords?speakerId=<id>

**List all vocabulary words for a speaker**

**Auth:** Required

**Response:** `VocabWord[]`

**Behavior:** Identical to other plurals

---

### GET|POST|DELETE /api/vocabWord?id=<id>

**Get, create, or delete a vocabulary word**

**Auth:** Required

**Request Body Example:**

```json
{
  "name": "Hello",
  "speakerId": "507f1f77bcf86cd799439011",
  "description": "Greeting word"
}
```

**Response:** Uses generic `updatedItem` field

---

## Response Field Naming Inconsistencies

| Endpoint | Operation | Success Response Field |
|----------|-----------|------------------------|
| `/api/speaker` | POST (create) | `updatedSpeaker` |
| `/api/speaker` | POST (update) | `updatedSpeaker` |
| `/api/place` | POST | `updatedPlace` |
| `/api/food` | POST | `updatedItem` (via generic handler) |
| `/api/activity` | POST | `updatedItem` |
| `/api/villager` | POST | `updatedItem` |
| `/api/vocabWord` | POST | `updatedItem` |

DELETE responses consistently use `deletedCount`. POST update responses sometimes use `updatedCount`, sometimes `modifiedCount`.

---

## Known Bugs & Quirks Summary

1. **Response field naming:** Inconsistent use of `updatedItem`, `updatedPlace`, `updatedSpeaker`, `updatedCount`, `modifiedCount`
2. **Default speaker auto-create:** GET `/api/speakers` creates default speaker in DB even for simple list requests

---

## AAC (Augmentative and Alternative Communication) Routes

These routes handle AAC phrase management and preference configuration. All AAC routes use better-auth authentication.

### Authorization Model

**Read operations** (GET phrases, GET preferences): Parent or Villager access
- Use `speakerAuthCheck()` pattern for existing speaker validation

**Write operations** (POST/PUT/DELETE phrases, POST preferences): **Caregiver-only** (parent only)
- Use `aacMutationAuthCheck(req, speakerId)` utility
- Helper verifies: session exists (401), speaker exists (404), `speaker.parentId === session.user.id` (403)

### ID validation

AAC routes use `isValidId` in `lib/aac/aac-auth.ts` to check for 24 hexadecimal characters. Invalid IDs return HTTP 400.

### GET /api/aac/phrase?id=<id>

**Fetch a single AAC phrase**

**Auth:** Required (parent or villager)

**Query Params:**
- `id` (required): Phrase ID

**Response:** `AacPhrase`

**Status Codes:**
- `200` — Success
- `400` — Invalid ID format
- `401` — Unauthorized
- `404` — Phrase not found
- `500` — Internal server error

**Example Response:**

```json
{
  "_id": "507f191e810c19729de860ea",
  "speakerId": "507f1f77bcf86cd799439011",
  "text": "Hello",
  "icon": "smile",
  "backgroundColor": "#ffd700",
  "category": "Social",
  "sortOrder": 1,
  "createdAt": "2026-06-29T10:30:00Z",
  "updatedAt": "2026-06-29T10:30:00Z",
  "lastUpdatedBy": "user_123abc"
}
```

---

### POST /api/aac/phrase

**Create a new AAC phrase**

**Auth:** Required (caregiver-only)

**Request Body:** `AacPhraseInput`

```json
{
  "speakerId": "507f1f77bcf86cd799439011",
  "text": "Hello",
  "icon": "smile",
  "backgroundColor": "#ffd700",
  "category": "Social",
  "sortOrder": 1
}
```

**Response:**

```json
{
  "insertedId": "507f191e810c19729de860ea"
}
```

**Status Codes:**
- `200` — Success
- `400` — Invalid input (validation error via Zod schema)
- `401` — Unauthorized (no session)
- `403` — Forbidden (not the speaker's parent/caregiver)
- `404` — Speaker not found
- `500` — Internal server error

**Validation Rules:**
- `text`: 1-200 characters, required
- `speakerId`: valid ID, required, must match speaker in auth check
- `sortOrder`: non-negative integer, optional
- Other fields: optional strings

**Server-side fields:**
- `createdAt`, `updatedAt`, `lastUpdatedBy` set by server; client values ignored

---

### PUT /api/aac/phrase?id=<id>

**Update an existing AAC phrase**

**Auth:** Required (caregiver-only)

**Query Params:**
- `id` (required): Phrase ID

**Request Body:** `AacPhraseInput` (same as POST)

**Response:**

```json
{
  "updated": true
}
```

**Status Codes:**
- `200` — Success
- `400` — Invalid ID format or invalid input
- `401` — Unauthorized (no session)
- `403` — Forbidden (not the speaker's parent, or phrase belongs to different speaker)
- `404` — Phrase or speaker not found
- `500` — Internal server error

**Notes:**
- Verifies phrase's `speakerId` belongs to user before updating (IDOR prevention)
- `createdAt` is NOT modified; only `updatedAt` and `lastUpdatedBy` are updated

---

### DELETE /api/aac/phrase?id=<id>

**Delete an AAC phrase**

**Auth:** Required (caregiver-only)

**Query Params:**
- `id` (required): Phrase ID

**Response:**

```json
{
  "deleted": true
}
```

**Status Codes:**
- `200` — Success
- `400` — Invalid ID format
- `401` — Unauthorized
- `403` — Forbidden (not the speaker's parent)
- `404` — Phrase or speaker not found
- `500` — Internal server error

---

### GET /api/aac/phrases?speakerId=<id>

**List all custom AAC phrases for a speaker**

**Auth:** Required (parent or villager)

**Query Params:**
- `speakerId` (required): Speaker ID

**Response:** `AacPhrase[]`

**Status Codes:**
- `200` — Success
- `400` — Invalid ID format
- `401` — Unauthorized
- `404` — Speaker not found
- `500` — Internal server error

**Sorting:** Results sorted by `sortOrder` ascending, then `createdAt` ascending

**Example Response:**

```json
[
  {
    "_id": "507f191e810c19729de860ea",
    "speakerId": "507f1f77bcf86cd799439011",
    "text": "Hello",
    "category": "Social",
    "sortOrder": 1,
    "createdAt": "2026-06-29T10:30:00Z",
    "updatedAt": "2026-06-29T10:30:00Z",
    "lastUpdatedBy": "user_123abc"
  }
]
```

---

### GET /api/aac/preferences?speakerId=<id>

**Fetch AAC user preferences for a speaker**

**Auth:** Required (parent or villager)

**Query Params:**
- `speakerId` (required): Speaker ID

**Response:** `AacUserPreferences` or default object

**Status Codes:**
- `200` — Success
- `400` — Invalid ID format
- `401` — Unauthorized
- `404` — Speaker not found
- `500` — Internal server error

**Behavior:**
- If preferences exist in DB, returns them
- If no preferences exist, returns **default object** (not 404):

```json
{
  "speakerId": "507f1f77bcf86cd799439011",
  "voiceName": null,
  "speechRate": 1,
  "speechPitch": 1,
  "speakOnSymbolTap": true,
  "phraseTapBehavior": "speak",
  "symbolSource": "mulberry",
  "symbolLabelPosition": "below",
  "mobileGridColumns": 3
}
```

**Example Response (from DB):**

```json
{
  "_id": "507f191e810c19729de860ea",
  "speakerId": "507f1f77bcf86cd799439011",
  "voiceName": "Google US English Female",
  "speechRate": 1.2,
  "speechPitch": 0.9,
  "speakOnSymbolTap": true,
  "phraseTapBehavior": "append",
  "symbolSource": "mulberry",
  "symbolLabelPosition": "below",
  "mobileGridColumns": 3,
  "updatedAt": "2026-06-29T10:30:00Z"
}
```

---

### POST /api/aac/preferences

**Upsert AAC user preferences for a speaker**

**Auth:** Required (caregiver-only)

**Request Body:** `AacUserPreferencesInput`

```json
{
  "speakerId": "507f1f77bcf86cd799439011",
  "voiceName": "Google US English Female",
  "speechRate": 1.2,
  "speechPitch": 0.9,
  "speakOnSymbolTap": true,
  "phraseTapBehavior": "append",
  "symbolSource": "mulberry",
  "symbolLabelPosition": "below",
  "mobileGridColumns": 3
}
```

**Response:**

```json
{
  "upserted": true
}
```

**Status Codes:**
- `200` — Success
- `400` — Invalid input (validation error)
- `401` — Unauthorized (no session)
- `403` — Forbidden (not the speaker's parent)
- `404` — Speaker not found
- `500` — Internal server error

**Validation Rules (Zod schema):**
- `speechRate`: 0.5–2.0, required
- `speechPitch`: 0.5–2.0, required
- `speakOnSymbolTap`: boolean, required
- `phraseTapBehavior`: 'speak' | 'append', required
- `symbolSource`: 'mulberry' | 'arasaac' | 'custom' | 'opensymbols', required
- `symbolLabelPosition`: 'below' | 'above' | 'hidden', required
- `mobileGridColumns`: 2 | 3 | 4, required
- `voiceName`: string, optional

**Behavior:**
- Uses Postgres `ON CONFLICT DO UPDATE` on `speakerId`
- Server sets `updatedAt` to current time; client value ignored

### GET /api/aac/symbols/search?q=<term>

Server-side proxy for the third-party OpenSymbols API — never calls it from
the client, since it requires a shared secret (`OPENSYMBOLS_API_SECRET`).
See [12: OpenSymbols API Integration](12-opensymbols-api.md) for the full
contract and caching design.

**Auth:** Requires a session (`auth.api.getSession`); no speaker scoping —
this is symbol search, not per-speaker data.

**Query params:**
- `q` — required, search term

**Response:** `AacSymbol[]` (same shape used by every `SymbolProvider`)

**Status Codes:**
- `200` — Success (may be an empty array)
- `400` — Missing `q` parameter
- `401` — Unauthorized (no session)
- `500` — OpenSymbols API error or misconfigured `OPENSYMBOLS_API_SECRET`
