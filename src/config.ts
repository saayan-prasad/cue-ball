// The app's name lives here, so renaming it later is a one-line change.
export const APP_NAME = 'Cue Ball';

/**
 * Which Firebase project the live site uses. These values are public by
 * design (every Firebase website ships them); what anyone may read or change
 * is decided by the security rules in firestore.rules.
 */
export const FIREBASE = {
  apiKey: 'AIzaSyDETMgs-EtSzIK4XSKhE5MKiHUm7Uj-iRo',
  authDomain: 'cueball-tuesdays.firebaseapp.com',
  projectId: 'cueball-tuesdays',
  storageBucket: 'cueball-tuesdays.firebasestorage.app',
  messagingSenderId: '191515134606',
  appId: '1:191515134606:web:475e8262e0ba972fba17df',
};

/**
 * The group of players this site is for. Everything is saved under it, so the
 * group can move to another pub without moving any data. Never change it.
 */
export const GROUP_ID = 'tuesdays';

/** The owner's Firebase user: can unlock anything at any time. Also in firestore.rules. */
export const OWNER_UID = 'k65HwWlsEQPgJeugDMEdXtPNUo33';

/**
 * The pub key is the password of this Firebase user, whose email nobody ever
 * sees or types. Also in firestore.rules.
 */
export const PUB_EMAIL = 'pub1@cueball-tuesdays.web.app';
