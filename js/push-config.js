/*
 * Public Firebase Web configuration for MVP v2.5 push notifications.
 * These values are public client identifiers, NOT server secrets.
 * Fill them from Firebase Console > Project settings > Your apps > Web app.
 */
self.PUSH_CONFIG={
  ENABLED:false,
  FIREBASE:{
    apiKey:'PASTE_FIREBASE_API_KEY',
    authDomain:'PASTE_PROJECT_ID.firebaseapp.com',
    projectId:'PASTE_PROJECT_ID',
    storageBucket:'PASTE_PROJECT_ID.firebasestorage.app',
    messagingSenderId:'PASTE_MESSAGING_SENDER_ID',
    appId:'PASTE_FIREBASE_APP_ID'
  },
  VAPID_KEY:'PASTE_WEB_PUSH_VAPID_PUBLIC_KEY'
};
