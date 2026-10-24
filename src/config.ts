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
 * Where the owner signs in: #/<this>. Nothing links to it, so pick something
 * nobody would guess; the password is what really protects it.
 */
export const OWNER_PAGE = 'backroom';

/** The owner's Firebase user: can do anything in every league. Also in firestore.rules. */
export const OWNER_UID = 'k65HwWlsEQPgJeugDMEdXtPNUo33';
