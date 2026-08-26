// IMPORTS
import { auth, db } from "./firebase.js";
import { requireAuth } from "./guard.js";
import {
  collection, getDocs, updateDoc, doc, getDoc,
  addDoc, serverTimestamp, query, where
} from "firebase/firestore";
import { signOut, onAuthStateChanged } from "firebase/auth";
import { verifyChain } from "./immut.js";
import { escapeHtml } from "./utils.js";


// INIT

document.addEventListener("DOMContentLoaded", () => {

  const assignFirBtn = document.getElementById("assignFirBtn");
  const promoteBtn = document.getElementById("promoteBtn");
  const verifyChainBtn = document.getElementById("verifyChainBtn");
  const settingsBtn = document.getElementById("settingsBtn");
  const settingsPanel = document.getElementById("settingsPanel");

  assignFirBtn?.addEventListener("click", assignFirToOfficer);
  promoteBtn?.addEventListener("click", promoteUser);

  verifyChainBtn?.addEventListener("click", verifyAllFirChains);

  settingsBtn?.addEventListener("click", () => {
    settingsPanel?.classList.toggle("hidden");
  });

  // Everything below is gated on the logged-in user actually being an
  // admin — the FIR table, dropdowns, and promote/assign actions used to
  // be reachable by ANY logged-in user just by opening this page. Now
  // requireAuth checks the role first and redirects otherwise.
  requireAuth(() => {
    loadAllFIRs();
    loadFirDropdown();
    loadOfficerDropdown();
    loadUsersForPromotion();
  }, ["admin"]);
});



// ADMIN PROFILE

const displayNameInput = document.getElementById("displayNameInput");
const adminEmail = document.getElementById("adminEmail");
const adminRole = document.getElementById("adminRole");
const lastLogin = document.getElementById("lastLogin");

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

window.updateDisplayName = async function () {
  const user = auth.currentUser;
  if (!user) return;

  const name = displayNameInput.value.trim();
  if (!name) return alert("Name required");

  try {
    await updateDoc(doc(db, "User", user.uid), {
      displayName: name,
      updatedAt: serverTimestamp()
    });
    await logAudit("ADMIN_PROFILE_UPDATED", { name });
    alert("✅ Profile updated");
  } catch (err) {
    console.error(err);
    alert("❌ Failed to update profile");
  }
};



// AUDIT LOGGING

async function logAudit(action, details = {}) {
  const user = auth.currentUser;
  if (!user) return;

  try {
    await addDoc(collection(db, "audit_logs"), {
      actorId: user.uid,
      actorEmail: user.email,
      action,
      details,
      timestamp: serverTimestamp()
    });
  } catch (err) {
    console.error("Audit log failed:", err);
  }
}



// LOAD FIRs

async function loadAllFIRs() {
  const table = document.getElementById("firTable");
  table.innerHTML = "";

  try {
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
        try {
          await updateDoc(doc(db, "FIRs", docSnap.id), {
            status: select.value
          });
          await logAudit("FIR_STATUS_CHANGED", {
            firId: fir.firId,
            status: select.value
          });
          loadAllFIRs();
        } catch (err) {
          console.error(err);
          alert("❌ Failed to update status");
        }
      });

      // 4 cells to match the 4 header columns: FIR ID / Complainant / Status / Update Status
      row.innerHTML = `
        <td>${escapeHtml(fir.firId)}</td>
        <td>${escapeHtml(fir.complainant?.name || "N/A")}</td>
        <td>${escapeHtml(fir.status || "Filed")}</td>
        <td></td>
      `;

      row.children[3].appendChild(select);
      table.appendChild(row);
    });

    document.getElementById("totalCases").textContent = total;
    document.getElementById("pendingCases").textContent = pending;
    document.getElementById("closedCases").textContent = closed;
  } catch (err) {
    console.error(err);
    table.innerHTML = `<tr><td colspan="4">Failed to load FIRs</td></tr>`;
  }
}



// FIR ASSIGNMENT

const assignFirSelect = document.getElementById("assignFirSelect");
const assignOfficerSelect = document.getElementById("assignOfficerSelect");
const promoteUserSelect = document.getElementById("promoteUserSelect");
const promoteRoleSelect = document.getElementById("promoteRoleSelect");

async function loadFirDropdown() {
  if (!assignFirSelect) return;
  assignFirSelect.innerHTML = '<option value="">-- Select FIR --</option>';

  const snap = await getDocs(collection(db, "FIRs"));
  snap.forEach(d => {
    const fir = d.data();
    if (!fir.assignedOfficerId) {
      const opt = document.createElement("option");
      opt.value = d.id;
      opt.textContent = fir.firId;
      assignFirSelect.appendChild(opt);
    }
  });
}

async function loadOfficerDropdown() {
  if (!assignOfficerSelect) return;
  assignOfficerSelect.innerHTML = '<option value="">-- Select Officer --</option>';

  const q = query(collection(db, "User"), where("role", "==", "officer"));
  const snap = await getDocs(q);

  snap.forEach(d => {
    const u = d.data();
    const opt = document.createElement("option");
    opt.value = d.id;
    opt.textContent = u.name;
    assignOfficerSelect.appendChild(opt);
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

  try {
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
  } catch (err) {
    console.error(err);
    msg.textContent = "❌ Failed to assign FIR";
  }
}



// USER PROMOTION

async function loadUsersForPromotion() {
  if (!promoteUserSelect) return;
  promoteUserSelect.innerHTML = '<option value="">-- Select User --</option>';

  const snap = await getDocs(collection(db, "User"));
  snap.forEach(d => {
    const u = d.data();
    if (u.role !== "admin") {
      const opt = document.createElement("option");
      opt.value = d.id;
      opt.textContent = `${u.name} (${u.role})`;
      promoteUserSelect.appendChild(opt);
    }
  });
}

async function promoteUser() {
  const userId = promoteUserSelect.value;
  const role = promoteRoleSelect.value;
  const msg = document.getElementById("promotionMsg");

  if (!userId || !role) return;

  try {
    await updateDoc(doc(db, "User", userId), {
      role,
      promotedAt: serverTimestamp()
    });

    await logAudit("USER_PROMOTED", { userId, role });
    msg.textContent = "✅ User promoted";

    loadUsersForPromotion();
  } catch (err) {
    console.error(err);
    msg.textContent = "❌ Failed to promote user";
  }
}



// FIR CHAIN VERIFICATION (all FIRs)

async function verifyAllFirChains() {
  const result = document.getElementById("verifyResult");
  result.textContent = "Verifying...";

  try {
    const snapshot = await getDocs(collection(db, "FIRs"));
    const failures = [];
    let count = 0;

    for (const docSnap of snapshot.docs) {
      const fir = docSnap.data();
      if (!fir.firId) continue;
      count++;

      const verdict = await verifyChain(fir.firId);
      if (!verdict.ok) {
        failures.push(`${fir.firId} (${verdict.status})`);
      }
    }

    result.textContent = failures.length === 0
      ? `✅ All ${count} FIR chain(s) verified`
      : `❌ ${failures.length}/${count} FIR(s) failed verification: ${failures.join(", ")}`;
  } catch (err) {
    console.error(err);
    result.textContent = "❌ Verification error";
  }
}


// LOGOUT
document.getElementById("logoutBtn")?.addEventListener("click", async () => {
  await signOut(auth);
  window.location.href = "index.html";
});