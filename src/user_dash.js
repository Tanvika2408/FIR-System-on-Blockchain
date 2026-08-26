// IMPORTS
import { auth, db } from "./firebase.js";
import { requireAuth } from "./guard.js";
import { doc,getDoc,collection,query,where,getDocs,updateDoc,serverTimestamp} from "firebase/firestore";
import {signOut} from "firebase/auth";
import { verifyChain } from './immut.js';
import {escapeHtml} from './utils.js';
import {linkEmailToAccount} from './accountLink.js';


//Auth guards
requireAuth((user, userData) => {
  loadProfile(user, userData);
  bindEvents();
  updateSettingsUI(user);
  updateWalletUI(userData);
});


// ================= UI =================

function bindEvents() {
  document.getElementById("checkFirBtn")?.addEventListener("click", fetchFIRs);

  const verifyBtn = document.getElementById("verifyFirBtn");
  const firIdInput = document.getElementById("verifyFirId")
  const resultEl = document.getElementById("verifyResult");

    verifyBtn?.addEventListener("click", async () => {
    const firId = firIdInput.value.trim();
    if (!firId) return alert("Enter an FIR ID first");

    verifyBtn.disabled = true;
    resultEl.textContent = "Verifying...";
    resultEl.style.color = "black";


    try{
    const verdict = await verifyChain(firId);
    
    if(verdict.ok) {
    resultEl.textContent = verdict.status == "NO_LOGS"
      ? "✅ VERIFIED: Original FIR (no modifications)"
      : "✅ VERIFIED: FIR is untampered";

    resultEl.style.color = "green";
  } else{
    resultE1.textContent = `❌ FAILED: ${verdict.status}`;
    resultEl.style.color = "red";
  }
} catch (err) {
  console.error(err);
  resultEl.textContent = "❌ Verification error";
  resultEl.style.color = "red";
} finally {
  verifyBtn.disabled = false;
}
    });
  }


// ================= PROFILE =================

async function loadProfile(user, userData) {
  
  document.getElementById("userEmail").textContent =
    user.email || "EWallet User";
  document.getElementById("userName").textContent =
    userData.displayName || "User";
  document.getElementById("userRole").textContent = 
   userData.role || "User";  

  if(userData.createdAt?.toDate) {
    document.getElementById("createdAt").textContent = userData.createdAt.toDate().toDateString();
  }
}


// ================= FIR LIST =================

async function fetchFIRs() {
  const firList = document.getElementById("firList");
  firList.innerHTML = "<p>Loading...</p>";

  try {
    const snap = await getDocs(
      query(
        collection(db, "FIRs"),
        where("userId", "==", auth.currentUser.uid)
      )
    );

    firList.innerHTML = "";

    if (snap.empty) {
      firList.innerHTML = "<p>No FIRs filed yet.</p>";
      return;
    }

    snap.forEach(docSnap => {
      const fir = docSnap.data();

      const div = document.createElement("div");
      div.innerHTML = `
        <p>
          <strong>FIR ID:</strong> ${escapeHtml(fir.firId)}<br>
          <strong>Status:</strong> ${escapeHtml(fir.status)}
        </p>
        <p><strong>Officer Remarks:</strong></p>
        <p style="
          background:#f9fafb;
          padding:10px;
          border-radius:6px;
          border-left:4px solid #16a34a;">
          ${escapeHtml(fir.officerRemarks || "No remarks yet")}
        </p>
        <hr>
      `;
      firList.appendChild(div);
    });
  } catch (err) {
    console.error(err);
    firList.innerHTML = "<p>Error loading FIR status</p>";
  }
}


// ================= SETTINGS / WALLET / AUTH =================

function updateSettingsUI(user) {

  const section = document.getElementById("linkEmailSection");
  if(section) section.style.display = user.email ? "none" : "block";
}

 
function updateWalletUI(userData) {
  const walletAddressEl = document.getElementById("walletAddress");
  const walletBtn = document.getElementById("connectWalletBtn");
  if (walletAddressEl) walletAddressEl.textContent = userData.wallet || "Not connected";
  if (walletBtn) walletBtn.style.display = userData.wallet ? "none" : "block";
  const displayNameInput = document.getElementById("displayNameInput");
  if (displayNameInput) displayNameInput.value = userData.displayName || "";
}

window.updateDisplayName = async () => {
  const name = document.getElementById("displayNameInput").value.trim();
  if (!name) return alert("Enter a name");

  try {
  await updateDoc(doc(db, "User", auth.currentUser.uid), {
    displayName: name,
    lastLogin: serverTimestamp()
  });

  alert("✅ Name updated");
} catch (err) {
  console.error(err);
  alert("❌ Failed to update name")
}
};

window.logoutUser = async () => {
  await signOut(auth);
  window.location.href = "index.html";
};


//Connect Wallet
 window.connectWallet = async function () { 
  if (!window.ethereum) {
  alert("MetaMask not detected");
  return; 
} 
  try {
     const accounts = await window.ethereum.request({ method: "eth_requestAccounts"}); 
     const address = accounts[0];
      await updateDoc(doc(db, "User", auth.currentUser.uid), { 
        wallet: address, 
        walletLinkedAt: serverTimestamp()
       });

      document.getElementById("walletAddress").textContent = address; 
      document.getElementById("connectWalletBtn").style.display = "none";
      alert("✅ Wallet connected successfully"); } 
      catch (err){
         console.error(err);
         alert("❌ Wallet connection failed"); 
        } 
      }; 

 window.linkEmail = async function () {
  const email = document.getElementById("linkEmail")?.value;
  const password = document.getElementById("linkPassword")?.value;
 
  try {
    await linkEmailToAccount(email, password);
    alert("✅ Email linked successfully");
    const section = document.getElementById("linkEmailSection");
    if (section) section.style.display = "none";
  } catch (err) {
    console.error(err);
    alert("❌ Failed to link email: " + (err.message || "please try again."));
  }
};
 

// SETTINGS TOGGLE
document.getElementById("settingsBtn")?.addEventListener("click", () => {
  const panel = document.getElementById("settingsPanel");
  if (!panel) return;

  panel.style.display =
    panel.style.display === "none" || panel.style.display === ""
      ? "block"
      : "none";
});
