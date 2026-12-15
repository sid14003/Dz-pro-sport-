import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildImmediatePrivateProfile,
  buildImmediatePublicProfile,
  buildRegistrationNumber,
} from '../src/utils/authProfileHelpers';

describe('Instant Auth Profile Hydration Helpers', () => {
  it('hydrates an immediate non-null public & private profile directly from Firebase Auth user without waiting on Firestore', () => {
    const pub = buildImmediatePublicProfile({
      user: {
        uid: 'uid-admin-12345',
        email: 'kharroubisidahmed@gmail.com',
        displayName: 'Sid Ahmed',
        photoURL: 'https://lh3.googleusercontent.com/avatar.png',
      },
      guestFavoriteTeams: ['mca', 'crb'],
      guestFavoriteNodes: ['dz-l1'],
      guestFavoriteAthletes: ['ath-1'],
      guestPrimaryTeamId: 'mca',
    });

    assert.equal(pub.uid, 'uid-admin-12345');
    assert.equal(pub.username, 'Sid_Ahmed');
    assert.equal(pub.displayName, 'Sid Ahmed');
    assert.equal(pub.registrationNumber, buildRegistrationNumber('uid-admin-12345'));
    assert.equal(pub.avatarUrl, 'https://lh3.googleusercontent.com/avatar.png');
    assert.equal(pub.favoriteTeamId, 'mca');
    assert.deepEqual(pub.favoriteTeamIds, ['mca', 'crb']);
    assert.deepEqual(pub.favoriteNodeIds, ['dz-l1']);
    assert.deepEqual(pub.favoriteAthleteIds, ['ath-1']);
    assert.equal(pub.isBanned, false);

    const priv = buildImmediatePrivateProfile({
      user: {
        uid: 'uid-admin-12345',
        email: 'kharroubisidahmed@gmail.com',
        displayName: 'Sid Ahmed',
      },
      displayName: pub.displayName,
    });

    assert.ok(priv);
    assert.equal(priv.uid, 'uid-admin-12345');
    assert.equal(priv.email, 'kharroubisidahmed@gmail.com');
    assert.equal(priv.fullName, 'Sid Ahmed');
  });

  it('prefers cached profile metadata and guards username/birthYear boundaries', () => {
    const pub = buildImmediatePublicProfile({
      user: {
        uid: 'uid-user-99',
        email: 'a@example.com',
        displayName: 'A',
      },
      cachedProfile: {
        uid: 'uid-user-99',
        username: 'dz_supporter',
        displayName: 'مناصر جزائري',
        registrationNumber: 'DZ-777888',
        favoriteTeamIds: ['jsk'],
        favoriteTeamId: 'jsk',
        badge: 'VIP',
        scorePoints: 120,
        isBanned: false,
      },
      guestFavoriteTeams: ['usma'],
    });

    assert.equal(pub.username, 'dz_supporter');
    assert.equal(pub.displayName, 'مناصر جزائري');
    assert.equal(pub.registrationNumber, 'DZ-777888');
    assert.equal(pub.favoriteTeamId, 'jsk');
    assert.deepEqual(pub.favoriteTeamIds, ['jsk']);
    assert.equal(pub.badge, 'VIP');
    assert.equal(pub.scorePoints, 120);

    const invalidBirthPriv = buildImmediatePrivateProfile({
      user: { uid: 'uid-user-99', email: 'a@example.com' },
      displayName: 'Test',
      pending: { birthYear: 1850 },
    });
    assert.ok(invalidBirthPriv);
    assert.equal(invalidBirthPriv.birthYear, undefined);
  });
});
