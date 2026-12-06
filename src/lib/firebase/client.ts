"use client";
import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";

// The web config is public by design; access is controlled by security rules and server checks.
// NEXT_PUBLIC_* values are inlined at build time: on Vercel they must be set in Project → Settings →
// Environment Variables before the build, or the browser has no Firebase project to talk to.
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

/**
 * False when the build had no Firebase web config. Firebase is then never started (getAuth would throw
 * "auth/invalid-api-key" while the server renders the page, taking the whole page down), and the sign-in
 * screens say that sign-in isn't set up instead. Check it before using clientAuth or clientDb.
 */
export const firebaseWebConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId && firebaseConfig.appId);

export const firebaseApp: FirebaseApp = firebaseWebConfigured ? (getApps().length ? getApp() : initializeApp(firebaseConfig)) : (null as unknown as FirebaseApp);
export const clientAuth: Auth = firebaseWebConfigured ? getAuth(firebaseApp) : (null as unknown as Auth);
/** Firestore from the browser: only reads and writes that firestore.rules allows (own authorization record; owner manages staff). */
export const clientDb: Firestore = firebaseWebConfigured ? getFirestore(firebaseApp) : (null as unknown as Firestore);
