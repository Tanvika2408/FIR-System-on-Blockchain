// IMPORTS
import { auth, db } from "./firebase.js";
import { requireAuth } from "./guard.js";
import {
  collection, getDocs, updateDoc, doc, getDoc,
  addDoc, serverTimestamp, query, where
} from "firebase/firestore";
import { signOut, onAuthStateChanged } from "firebase/auth";
import { verifyChain } from "./immut.js";


// INIT

document.addEventListener("DOMContentLoaded", () => {

  // 🔧 FIX: missing DOM references
  const assignFirBtn = document.getElementById("assignFirBtn");
  const promoteBtn = document.getElementById("promoteBtn");
  const verifyChainBtn = document.getElementById("verifyChainBtn");

  assignFirBtn.addEventListener("click", assignFirToOfficer);
  promoteBtn.addEventListener("click", promoteUser);

  // 🔧 FIX: typo addEventlistener → addEventListener
  verifyChainBtn.addEventListener("click", async () => {
    const result = document.getElementById("verifyResult");
    result.textContent = "Verifying...";

    const isValid = await verifyChain();
    result.textContent = isValid
      ? "✅ FIR chain is valid"
      : "❌ FIR chain has been tampered";
  });

  requireAuth(() => {
    loadAllFIRs();
    loadFirDropdown();
    loadOfficerDropdown();
    loadUsersForPromotion();
  });
});



// ADMIN PROFILE

const displayNameInput = document.getElementById("displayNameInput");
const adminEmail = document.getElementById("adminEmail");
const adminRole = document.getElementById("adminRole");
const lastLogin = document.getElementById("lastLogin");

// 🔧 FIX: HTML button has NO id, uses inline onclick
// <button onclick="updateDisplayName()">Save Name</button>

onAuthStateChanged(auth, async user => {
  if (!user) return;

  adminEmail.textContent = user.email || "—";
  lastLogin.textContent = user.metadata.lastSignInTime
    ? new Date(user.metadata.lastSignInTime).toLocaleString()
    : "—";

  const snap = await getDoc(doc(db, "User", user.uid));
  if (!snap.exists()) return;

  const data = snap.data();
  if (data.role !== "admin") return;

  adminRole.textContent = data.role;
  displayNameInput.value = data.displayName || "";
});

// 🔧 FIX: function name must match inline HTML onclick
window.updateDisplayName = async function () {
  const user = auth.currentUser;
  if (!user) return;

  const name = displayNameInput.value.trim();
  if (!name) return alert("Name required");

  await updateDoc(doc(db, "User", user.uid), {
    displayName: name,
    updatedAt: serverTimestamp()
  });

  await logAudit("ADMIN_PROFILE_UPDATED", { name });
  alert("✅ Profile updated");
};



// SETTINGS PANEL

document.addEventListener("DOMContentLoaded", () => {
  const settingsBtn = document.getElementById("settingsBtn");
  const settingsPanel = document.getElementById("settingsPanel");

  settingsBtn.addEventListener("click", () => {
    settingsPanel.classList.toggle("hidden");
  });
});



// AUDIT LOGGING

async function logAudit(action, details = {}) {
  const user = auth.currentUser;
  if (!user) return;

  await addDoc(collection(db, "audit_logs"), {
    actorId: user.uid,
    actorEmail: user.email,
    action,
    details,
    timestamp: serverTimestamp()
  });
}



// LOAD FIRs

async function loadAllFIRs() {
  const table = document.getElementById("firTable");
  table.innerHTML = "";

  const snapshot = await getDocs(collection(db, "FIRs"));

  let total = 0, pending = 0, closed = 0;

  snapshot.forEach(docSnap => {
    const fir = docSnap.data();
    total++;

    fir.status === "Closed" ? closed++ : pending++;

    const row = document.createElement("tr");
    const select = document.createElement("select");

    ["Filed", "Under Investigation", "Closed"].forEach(status => {
      const opt = document.createElement("option");
      opt.value = status;
      opt.textContent = status;
      if (fir.status === status) opt.selected = true;
      select.appendChild(opt);
    });

    select.addEventListener("change", async () => {
      await updateDoc(doc(db, "FIRs", docSnap.id), {
        status: select.value
      });

      await logAudit("FIR_STATUS_CHANGED", {
        firId: fir.firId,
        status: select.value
      });

      loadAllFIRs();
    });

    row.innerHTML = `
      <td>${fir.firId}</td>
      <td>${fir.complainant?.name || "N/A"}</td>
      <td></td>
    `;

    row.children[2].appendChild(select);
    table.appendChild(row);
  });

  document.getElementById("totalCases").textContent = total;
  document.getElementById("pendingCases").textContent = pending;
  document.getElementById("closedCases").textContent = closed;
}



// FIR ASSIGNMENT

async function loadFirDropdown() {
  const select = document.getElementById("assignFirSelect");
  select.innerHTML = '<option value="">-- Select FIR --</option>';

  const snap = await getDocs(collection(db, "FIRs"));
  snap.forEach(d => {
    const fir = d.data();
    if (!fir.assignedOfficerId) {
      select.innerHTML += `<option value="${d.id}">${fir.firId}</option>`;
    }
  });
}

async function loadOfficerDropdown() {
  const select = document.getElementById("assignOfficerSelect");
  select.innerHTML = '<option value="">-- Select Officer --</option>';

  const q = query(collection(db, "User"), where("role", "==", "officer"));
  const snap = await getDocs(q);

  snap.forEach(d => {
    const u = d.data();
    select.innerHTML += `<option value="${d.id}">${u.name}</option>`;
  });
}

async function assignFirToOfficer() {
  const firId = assignFirSelect.value;
  const officerId = assignOfficerSelect.value;
  const msg = document.getElementById("assignMsg");

  if (!firId || !officerId) {
    msg.textContent = "Select FIR & Officer";
    return;
  }

  const officer = await getDoc(doc(db, "User", officerId));
  if (!officer.exists()) return;

  await updateDoc(doc(db, "FIRs", firId), {
    assignedOfficerId: officerId,
    assignedOfficerName: officer.data().name,
    assignedAt: serverTimestamp(),
    status: "Under Investigation"
  });

  await logAudit("FIR_ASSIGNED", { firId, officerId });
  msg.textContent = "✅ FIR Assigned";

  loadFirDropdown();
  loadAllFIRs();
}



// USER PROMOTION

async function loadUsersForPromotion() {
  const select = document.getElementById("promoteUserSelect");
  select.innerHTML = '<option value="">-- Select User --</option>';

  const snap = await getDocs(collection(db, "User"));
  snap.forEach(d => {
    const u = d.data();
    if (u.role !== "admin") {
      select.innerHTML += `<option value="${d.id}">${u.name} (${u.role})</option>`;
    }
  });
}

async function promoteUser() {
  const userId = promoteUserSelect.value;
  const role = promoteRoleSelect.value;
  const msg = document.getElementById("promotionMsg");

  if (!userId || !role) return;

  await updateDoc(doc(db, "User", userId), {
    role,
    promotedAt: serverTimestamp()
  });

  await logAudit("USER_PROMOTED", { userId, role });
  msg.textContent = "✅ User promoted";

  loadUsersForPromotion();
}



// LOGOUT
document.getElementById("logoutBtn")?.addEventListener("click", async () => {
  await signOut(auth);
  window.location.href = "index.html";
});
