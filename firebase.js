import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

// Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyCP4bDT1uuWb7mTevYWHXLzftOhSl26FUc",
  authDomain: "redesigning-pinterest.firebaseapp.com",
  projectId: "redesigning-pinterest",
  storageBucket: "redesigning-pinterest.firebasestorage.app",
  messagingSenderId: "187772198099",
  appId: "1:187772198099:web:1829b7ed2829784396c826"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Authentication
const auth = getAuth(app);

// Initialize Firestore
const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

// Export for other JavaScript files
export { app, auth, db };

console.log("Firebase initialized successfully!");
import {
  GoogleAuthProvider,
  signInWithPopup
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
  doc,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

// Google authentication provider
const provider = new GoogleAuthProvider();

// Google login
async function loginWithGoogle() {
  try {
    const result = await signInWithPopup(auth, provider);
    const user = result.user;

    // Save user information to Firestore
    await setDoc(doc(db, "users", user.uid), {
      uid: user.uid,
      name: user.displayName,
      email: user.email,
      photoURL: user.photoURL,
      lastLogin: serverTimestamp()
    }, { merge: true });

    console.log("Login successful:", user.displayName);
    console.log("User data saved to Firestore!");

    return user;

  } catch (error) {
    console.error("Login or save failed:", error);
    throw error;
  }
}

export { loginWithGoogle };
const logoutButton = document.querySelector('[data-google-logout]');
if (logoutButton) {
  const loginButton = document.querySelector('#googleLogin');
  onAuthStateChanged(auth, user => {
    logoutButton.hidden = !user;
    if (loginButton) loginButton.hidden = Boolean(user);
  });

  logoutButton.addEventListener('click', async () => {
    logoutButton.disabled = true;
    try {
      await signOut(auth);
    } catch (error) {
      console.error('Could not log out.', error);
    } finally {
      logoutButton.disabled = false;
    }
  });
}
