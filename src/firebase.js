// src/firebase.js

import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

// Your config
const firebaseConfig = {
  apiKey: "AIzaSyDb0rvZPw9NED9gyPAJvSSvt-zxvItHitc",
  authDomain: "env-dashboard-84816.firebaseapp.com",
  projectId: "env-dashboard-84816",
  storageBucket: "env-dashboard-84816.firebasestorage.app",
  messagingSenderId: "482153867388",
  appId: "1:482153867388:web:81391e7f771379d09481f9",
  measurementId: "G-WY83W6F4NW"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// 🔥 THIS is what we need
const db = getFirestore(app);

export { db };