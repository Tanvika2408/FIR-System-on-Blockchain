import { initializeApp} from "firebase/app";
import{getFirestore} from "firebase/firestore";
import{getAuth} from "firebase/auth";
import {getStorage, ref as storageRef, uploadBytes} from  "firebase/storage";


//App initialisation to connect firebase backend 
const firebaseApp = initializeApp({
  apiKey: "AIzaSyCnevPcGp8dT2mWk7GTBijTVRPtDrPNC7M",
  authDomain: "auth-91607.firebaseapp.com",
  databaseURL: "https://auth-91607-default-rtdb.firebaseio.com",
  projectId: "auth-91607",
  storageBucket: "auth-91607.firebasestorage.app",
  messagingSenderId: "828739180442",
  appId: "1:828739180442:web:e1e79409d11ed1b5a60c23",
  measurementId: "G-W2T32J8R8V"
});
const db = getFirestore(firebaseApp);
const auth =  getAuth(firebaseApp);
const storage = getStorage(firebaseApp);

//export so that other files can import it
export {auth, db, storage};