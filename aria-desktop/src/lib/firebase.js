import { initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  updateProfile,
} from "firebase/auth";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

export const firebaseConfigErrorMessage =
  "Firebase auth is not configured. Add the VITE_FIREBASE_* values to aria-desktop/.env.";

export const googlePopupUnavailableMessage =
  "Google sign-in is only available from an http(s) origin. Use email sign-in in the packaged desktop app.";

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId
);

export const isGooglePopupSupported =
  typeof window !== "undefined" && /^https?:$/.test(window.location.protocol);

const app = isFirebaseConfigured ? initializeApp(firebaseConfig) : null;
export const auth = app ? getAuth(app) : null;

const googleProvider = new GoogleAuthProvider();
googleProvider.addScope("https://www.googleapis.com/auth/calendar.readonly");
googleProvider.addScope("https://www.googleapis.com/auth/gmail.readonly");

export const loginWithGoogle = () => {
  if (!auth) {
    return Promise.reject(new Error(firebaseConfigErrorMessage));
  }
  if (!isGooglePopupSupported) {
    return Promise.reject(new Error(googlePopupUnavailableMessage));
  }
  return signInWithPopup(auth, googleProvider);
};

export const loginWithEmail = (email, password) =>
  auth
    ? signInWithEmailAndPassword(auth, email, password)
    : Promise.reject(new Error(firebaseConfigErrorMessage));

export const signupWithEmail = async (email, password, displayName) => {
  if (!auth) throw new Error(firebaseConfigErrorMessage);
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  if (displayName) {
    await updateProfile(cred.user, { displayName });
  }
  return cred;
};

export const logout = () =>
  auth
    ? signOut(auth)
    : Promise.reject(new Error(firebaseConfigErrorMessage));

export default app;
