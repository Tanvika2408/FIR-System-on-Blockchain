import {auth, db} from "./firebase.js";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signInAnonymously, signInWithCustomToken} from "firebase/auth";
import { doc, setDoc, getDoc, serverTimestamp} from "firebase/firestore";
import {authenticateWithMetaMask}  from "./metamaskAuth.js"


//metamask wallet login
document.getElementById("connectWalletBtn").addEventListener("click", async () => {
  const status = document.getElementById("walletStatus");

  try {
    status.textContent = "Connecting wallet...";
   //connects to metamask
  const result = await authenticateWithMetaMask();
  //if no result comes
if (!result) throw new Error("MetaMask auth failed");
//metamask returns an address
const { walletAddress } = result;
    //signInAnonymously creates a temporary anonymous account unless it is later linked to email etc.
    //it returns an object of userCredential.
    const cred = await signInAnonymously(auth);
    //userCredential.user is user object
    const uid = cred.user.uid;
    //stores it in firestore database
    await setDoc(doc(db, "User", uid),//creates doc if it doesnt exist updates if it already does.
      {
        wallet: walletAddress.toLowerCase(),
        role: "user",
        authType: "metamask",
        createdAt: serverTimestamp()
      },
      { merge: true }
    );
    //login successful and directs to user dashboard

    status.textContent = "✅ Wallet login successful";
    window.location.href = "user_dash.html";

  }  catch (err) {
  //if metamask login fails   
    console.error(err);

    if (err.code=== 4001) {
      status.textContent = "❌ MetaMask not available";
    } else if (err.code === 4001) {
      status.textContent = "❌ Wallet request rejected";
    } else {
      status.textContent = "❌ Wallet login failed";
    }
  }
});




      
      
window.showSignup = function() {

    document.getElementById("loginForm").style.display = "none"; //hides loginform
    document.getElementById("signupForm").style.display = "block";//makes signup form block level element

};

window.showLogin = function(){
    
    document.getElementById("loginForm").style.display = "block"; //loginform is block level element
    document.getElementById("signupForm").style.display = "none"; //hides signup form

};

//signup Func

window.signup = async function () {
  const name = document.getElementById("signupName").value; 
  const email = document.getElementById("signupEmail").value.trim();
  const password = document.getElementById("signupPassword").value;

  try {
    const cred = await createUserWithEmailAndPassword(auth, email, password);//returns userCredential object
    const user = cred.user;//retirns user object

    // 🔐 Always create as user
    await setDoc(doc(db, "User", user.uid), {
      name,
      email,
      role: "user",
      createdAt: serverTimestamp()
    });

    alert("Signup successful!");
  } catch (err) {
    alert("Signup failed: " + err.message);
  }
};

//Login Function
//async-makes a func return a promise await-makes the func pause for the promise
window.login = async function () {
  const email = document.getElementById("loginEmail").value;
  const password = document.getElementById("loginPassword").value;

  try {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    const uid = cred.user.uid;

    const snap = await getDoc(doc(db, "User", uid));//getdoc returns a documentsnapshot object
   //if document doesnot exist or user is not signed up
    if (!snap.exists()) {
      alert("User record not found");
      return;
    }
//goes here if user exists
    const role = snap.data().role;
//directs to dashboard according to dashboard
    if (role === "admin") {
      window.location.href = "admin_dash.html";
    } else if (role === "officer") {
      window.location.href = "officer_dash.html";
    } else {
      window.location.href = "user_dash.html";
    }
  } catch (err) {
    //if login fails
    alert("Login failed: " + err.message);
  }
};
