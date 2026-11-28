import { relations } from 'drizzle-orm';
import { integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

// Define the 'users' table
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(), // Firebase Auth UID
  email: text('email').notNull(),
  displayName: text('display_name'),
  username: text('username'),
  createdAt: timestamp('created_at').defaultNow(),
});

// Define the 'call_logs' table
export const callLogs = pgTable('call_logs', {
  id: serial('id').primaryKey(),
  callerUid: text('caller_uid').notNull(),
  receiverUid: text('receiver_uid').notNull(),
  callType: text('call_type').notNull().default('voice'), // voice or video
  status: text('status').notNull().default('ended'), // accepted, rejected, missed, ended
  duration: integer('duration').default(0), // in seconds
  createdAt: timestamp('created_at').defaultNow(),
});

// Define the 'messages' table
export const messages = pgTable('messages', {
  id: serial('id').primaryKey(),
  senderUid: text('sender_uid').notNull(),
  receiverUid: text('receiver_uid').notNull(),
  content: text('content').notNull(),
  type: text('type').default('text'), // text, audio, image, video
  createdAt: timestamp('created_at').defaultNow(),
});

// Define relations for users
export const usersRelations = relations(users, ({ many }) => ({
  sentMessages: many(messages, { relationName: 'sentMessages' }),
}));

export const messagesRelations = relations(messages, ({ one }) => ({
  sender: one(users, {
    fields: [messages.senderUid],
    references: [users.uid],
    relationName: 'sentMessages',
  }),
}));
