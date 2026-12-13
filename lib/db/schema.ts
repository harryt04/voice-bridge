import { randomBytes } from 'node:crypto'
import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core'

// Keep the existing 24-character IDs in API responses and sharing links.
export const newId = () => randomBytes(12).toString('hex')
const id = () => text('id').primaryKey().$defaultFn(newId)
const updatedAt = () =>
  timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()

export const speakers = pgTable(
  'speakers',
  {
    _id: id(),
    name: text('name').notNull(),
    parentId: text('parent_id').notNull(),
    villagerIds: text('villager_ids').array().notNull().default([]),
    isArchived: boolean('is_archived').notNull().default(false),
    lastUpdatedBy: text('last_updated_by'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.parentId), index().using('gin', t.villagerIds)],
)

const speakerId = () =>
  text('speaker_id')
    .notNull()
    .references(() => speakers._id, { onDelete: 'cascade' })

export const cards = pgTable(
  'cards',
  {
    _id: id(),
    speakerId: speakerId(),
    kind: text('kind', {
      enum: ['foods', 'activities', 'places', 'villagers', 'vocabWords'],
    }).notNull(),
    name: text('name').notNull(),
    description: text('description'),
    imageUrl: text('image_url'),
    imageBase64: text('image_base64'),
    address: text('address'),
    dictationUrl: text('dictation_url'),
    lastUpdatedBy: text('last_updated_by'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.speakerId, t.kind, t.createdAt)],
)

export type CardKind = typeof cards.$inferSelect.kind

export const phrases = pgTable(
  'aac_phrases',
  {
    _id: id(),
    speakerId: speakerId(),
    text: text('text').notNull(),
    icon: text('icon'),
    backgroundColor: text('background_color'),
    category: text('category'),
    sortOrder: integer('sort_order'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: updatedAt(),
    lastUpdatedBy: text('last_updated_by'),
  },
  (t) => [index().on(t.speakerId, t.sortOrder, t.createdAt)],
)

export const preferences = pgTable('aac_preferences', {
  _id: id(),
  speakerId: speakerId().unique(),
  voiceName: text('voice_name'),
  speechRate: doublePrecision('speech_rate').notNull().default(1),
  speechPitch: doublePrecision('speech_pitch').notNull().default(1),
  speakOnSymbolTap: boolean('speak_on_symbol_tap').notNull().default(true),
  phraseTapBehavior: text('phrase_tap_behavior').notNull().default('speak'),
  symbolSource: text('symbol_source').notNull().default('mulberry'),
  symbolLabelPosition: text('symbol_label_position').notNull().default('below'),
  mobileGridColumns: integer('mobile_grid_columns').notNull().default(3),
  updatedAt: updatedAt(),
})
