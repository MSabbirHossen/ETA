import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import mongoose, { Types } from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { UserRole, UserStatus } from '@eta/types';

/**
 * Runs the real app against a real MongoDB replica set. Only Firebase token
 * verification is replaced: tests mock it so that a token is simply the user's uid.
 */
export async function startApi() {
  const replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replicaSet.getUri('eta_integration'));
  const { createApp } = await import('../app.js');
  // Unique indexes are part of what is being tested
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));

  const server: Server = createApp().listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;

  return {
    async request(method: string, path: string, uid?: string, body?: unknown, headers = {}) {
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          ...(uid ? { Authorization: `Bearer ${uid}` } : {}),
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...headers,
        },
        body: typeof body === 'string' ? body : body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await response.text();
      let json: any;
      try {
        json = JSON.parse(text);
      } catch {
        json = undefined;
      }
      return { status: response.status, json, headers: response.headers };
    },
    async stop() {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      await mongoose.disconnect();
      await replicaSet.stop();
    },
  };
}

export async function createUser(uid: string, role: UserRole, extra: Record<string, unknown> = {}) {
  const { User } = await import('../modules/users/user.model.js');
  return User.create({
    firebaseUid: uid,
    name: uid,
    email: `${uid}@example.com`,
    emailVerified: true,
    roles: [role],
    activeRole: role,
    status: UserStatus.ACTIVE,
    ...extra,
  });
}

export const newId = () => new Types.ObjectId();
