// IMPORTS
import { auth, db } from "./firebase.js";
import { requireAuth } from "./guard.js";
import {
  doc,
  getDoc,
  collection,
  query,
  where,
  getDocs,
  updateDoc,
  serverTimestamp,
  orderBy
} from "firebase/firestore";
import {
  onAuthStateChanged,
  signOut
} from "firebase/auth";
import { sha256, stableStringify } from "./immut.js";


// AUTH GUARD
requireAuth(async () => {
  await loadProfile();
  bindEvents();
});


// ================= FIR INTEGRITY =================

async function verifyFIRIntegrity(firId) {
  try {
    const logSnap = await getDocs(
      query(
        collection(db, "immutableLogs"),
        where("firId", "==", firId),
        orderBy("timestamp", "asc")
      )
    );

    let prevHash = "GENESIS_HASH";
    let lastBlock = null;

    for (const docSnap of logSnap.docs) {
      const block = docSnap.data();

      const recalculated = sha256(
        prevHash + Number(block.timestamp) + block.dataHash
      );

      if (recalculated !== block.hash) return false;

      prevHash = block.hash;
      lastBlock = block;
    }

    if (!lastBlock) return true;

    const firSnap = await getDoc(doc(db, "FIRs", firId));
    if (!firSnap.exists()) return false;

    const fir = firSnap.data();
    delete fir.lastUpdated;
    delete fir.lastEditedAt;

    const currentHash = sha256(
      stableStringify({
        action: lastBlock.action,
        data: fir
      })
    );

    return currentHash === lastBlock.dataHash;
  } catch (err) {
    console.error("Verification error:", err);
    return false;
  }
}


// ================= UI =================

function bindEvents() {
  document
    .getElementById("checkFirBtn")
    .addEventListener("click", fetchFIRs);

  const verifyBtn = document.getElementById("verifyFirBtn");
  const resultEl = document.getElementById("verifyResult");

  verifyBtn.addEventListener("click", async () => {
    const firId = verifyBtn.dataset.firid;
    if (!firId) return alert("Select an FIR first");

    verifyBtn.disabled = true;
    resultEl.textContent = "Verifying...";
    resultEl.style.color = "black";

    const ok = await verifyFIRIntegrity(firId);

    resultEl.textContent = ok
      ? "✅ VERIFIED: FIR is untampered"
      : "❌ FAILED: FIR tampered";

    resultEl.style.color = ok ? "green" : "red";
    verifyBtn.disabled = false;
  });
}


// ================= PROFILE =================

async function loadProfile() {
  
  document.getElementById("userEmail").textContent =
    auth.currentUser.email || "EWallet User";

  const snap = await getDoc(doc(db, "User", auth.currentUser.uid));
  if (!snap.exists()) return;

  const data = snap.data();
  document.getElementById("userName").textContent =
    data.displayName || "User";
  document.getElementById("userRole").textContent =
    data.role || "User";

  if (data.createdAt?.toDate) {
    document.getElementById("createdAt").textContent =
      data.createdAt.toDate().toDateString();
  }
}


// ================= FIR LIST =================

async function fetchFIRs() {
  const firList = document.getElementById("firList");
  const verifyBtn = document.getElementById("verifyFirBtn");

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
      verifyBtn.dataset.firid = fir.firId;

      const div = document.createElement("div");
      div.innerHTML = `
        <p>
          <strong>FIR ID:</strong> ${fir.firId}<br>
          <strong>Status:</strong> ${fir.status}
        </p>
        <p><strong>Officer Remarks:</strong></p>
        <p style="
          background:#f9fafb;
          padding:10px;
          border-radius:6px;
          border-left:4px solid #16a34a;">
          ${fir.officerRemarks || "No remarks yet"}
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
  document.getElementById("linkEmailSection").style.display =
    user.email ? "none" : "block";
}

onAuthStateChanged(auth, user => {
  if (!user) return (window.location.href = "index1.html");
  updateSettingsUI(user);
  loadSettings();
  updateWalletUI();
});

async function loadSettings() {
  const snap = await getDoc(doc(db, "User", auth.currentUser.uid));
  if (!snap.exists()) return;

  const data = snap.data();
  document.getElementById("walletAddress").textContent =
    data.wallet || "Not connected";
  document.getElementById("displayNameInput").value =
    data.displayName || "";
}

window.updateDisplayName = async () => {
  const name = document.getElementById("displayNameInput").value.trim();
  if (!name) return alert("Enter a name");

  await updateDoc(doc(db, "User", auth.currentUser.uid), {
    displayName: name,
    lastLogin: serverTimestamp()
  });

  alert("✅ Name updated");
};

window.logoutUser = async () => {
  await signOut(auth);
  window.location.href = "index.html";
};



//Connect Wallet
 window.connectWallet = async function () { 
  if (!window.ethereum) {
  alert("MetaMask not detected"); return; } 
  try { const accounts = await window.ethereum.request({ method: "eth_requestAccounts", }); 
     const address = accounts[0]; // Store wallet as profile data
      await updateDoc(doc(db, "User", auth.currentUser.uid), { wallet: address, walletLinkedAt: serverTimestamp(), }); 
   document.getElementById("walletAddress").textContent = address; 
      alert("✅ Wallet connected successfully"); } 
      catch (err)
       { console.error(err);
         alert("❌ Wallet connection failed"); } }; //Update Wallet 
         async function updateWalletUI() { 
          const snap = await getDoc(doc(db, "User", auth.currentUser.uid));
           const walletBtn = document.getElementById("connectWalletBtn");
            if (snap.exists() && snap.data().wallet) { walletBtn.style.display = "none";}//if wallet already exists dont show connectwallet button }
             else { walletBtn.style.display = "block"; } } //will run on every reload even if user is logged in 
             onAuthStateChanged(auth, user => { if (user) updateWalletUI(); });


// ==========================
// SETTINGS TOGGLE
// ==========================
document.getElementById("settingsBtn")?.addEventListener("click", () => {
  const panel = document.getElementById("settingsPanel");
  if (!panel) return;

  panel.style.display =
    panel.style.display === "none" || panel.style.display === ""
      ? "block"
      : "none";
});
