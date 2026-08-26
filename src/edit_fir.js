// IMPORTS

import { db } from "./firebase.js";
import {getDoc, doc, updateDoc, serverTimestamp, addDoc, collection, query, where, orderBy, limit, getDocs} from "firebase/firestore";
import{onAuthStateChanged} from "firebase/auth";
import { sha256 } from "./immut.js";

// GET FIR ID FROM URL
const urlParams = new URLSearchParams(window.location.search);
const firId = urlParams.get("firId");

if (!firId) {
  alert("Invalid FIR ID");
  window.location.href = "officer_dash.html";
}

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    alert("Please log in to access this page.");
    window.location.href = "index1.html";
    return;
  }
  try {
    const userSnap = await getDoc(doc(db, "User", user.uid));
    if (!userSnap.exists() || userSnap.data()?.role !=="officer") {
      alert("Unauthorized access: Officer role required");
      window.location.href = "index1.html";
      return;
    }

    const firSnap = await getDoc(doc(db, "FIRs", firId));
    if(!firSnap.exists()) {
      alert("FIR not found");
      window.location.href = "officer_dash.html";
      return;
    }

    renderFirForm(fir);
    setupFormSubmit(user.uid);

  } catch (error) {
    console.error("Authorization")
  }
})

// ==========================
// LOAD FIR INTO FORM
// ==========================
async function loadFir() {
  const snap = await getDoc(doc(db, "FIRs", firId));

  if (!snap.exists()) {
    alert("FIR not found");
    return;
  }

  const fir = snap.data();

  // BASIC INFO
  document.getElementById("policeStation").value =
    fir.policeStation || "";

  document.getElementById("district").value =
    fir.district || "";

  // COMPLAINANT
  document.getElementById("cName").value =
    fir.complainant?.name || "";

  document.getElementById("guardian").value =
    fir.complainant?.guardian || "";

  document.getElementById("cAge").value =
    fir.complainant?.age || "";

  document.getElementById("cGender").value =
    fir.complainant?.gender || "";

  document.getElementById("cPhone").value =
    fir.complainant?.phone || "";

  document.getElementById("cEmail").value =
    fir.complainant?.email || "";

  document.getElementById("permAddress").value =
    fir.complainant?.permAddress || "";

  document.getElementById("presentAddress").value =
    fir.complainant?.presentAddress || "";

  // INCIDENT
  document.getElementById("incidentTime").value =
    fir.incident?.time || "";

  document.getElementById("incidentPlace").value =
    fir.incident?.place || "";

  document.getElementById("crimeType").value =
    fir.incident?.crimeType || "";

  document.getElementById("incidentDescription").value =
    fir.incident?.description || "";

  // PERSONS INVOLVED
  document.getElementById("victims").value =
    fir.personsInvolved?.victims || "";

  document.getElementById("suspects").value =
    fir.personsInvolved?.suspects || "";

  document.getElementById("witnesses").value =
    fir.personsInvolved?.witnesses || "";

  // PROPERTY
  document.getElementById("propertyDetails").value =
    fir.propertyDetails || "";
}

loadFir();

// ==========================
// GET PREVIOUS HASH
// ==========================
async function getPrevHashFromLogs(firId) {
  const q = query(
    collection(db, "immutableLogs"),
    where("firId", "==", firId),
    orderBy("timestamp", "desc"),
    limit(1)
  );

  const snap = await getDocs(q);

  if (snap.empty) return "GENESIS_HASH";

  return snap.docs[0].data().hash;
}



// ==========================
// SAVE / EDIT FIR
// ==========================

document.getElementById("firForm").addEventListener("submit", async (e) => {
    e.preventDefault();
  const updatedData = {
    policeStation: document.getElementById("policeStation").value,
    district: document.getElementById("district").value,

    complainant: {
      name: document.getElementById("cName").value,
      guardian: document.getElementById("guardian").value,
      age: document.getElementById("cAge").value,
      gender: document.getElementById("cGender").value,
      phone: document.getElementById("cPhone").value,
      email: document.getElementById("cEmail").value,
      permAddress: document.getElementById("permAddress").value,
      presentAddress: document.getElementById("presentAddress").value,
    },

    incident: {
      time: document.getElementById("incidentTime").value,
      place: document.getElementById("incidentPlace").value,
      crimeType: document.getElementById("crimeType").value,
      description: document.getElementById("incidentDescription").value,
    },

    personsInvolved: {
      victims: document.getElementById("victims").value,
      suspects: document.getElementById("suspects").value,
      witnesses: document.getElementById("witnesses").value,
    },

    propertyDetails: document.getElementById("propertyDetails").value,
    lastEditedAt: serverTimestamp(),
  };

  // 1️⃣ Update FIR
  await updateDoc(doc(db, "FIRs", firId), updatedData);

  // 2️⃣ Immutable log
  const prevHash = await getPrevHashFromLogs(firId);
  const timestamp = Date.now();
  const dataHash = sha256(JSON.stringify(updatedData));
  const hash = sha256(prevHash + timestamp + dataHash);

  await addDoc(collection(db, "immutableLogs"), {
    firId,
    action: "FIR_EDITED",
    dataHash,
    prevHash,
    hash,
    timestamp
  });

  alert("✅ FIR updated and tampering logged");
});

onAuthStateChanged(auth, async (user) => {
  if (!user) return;

  const snap = await getDoc(doc(db, "User", user.uid));
  if (!snap.exists() || snap.data().role !== "officer") {
    alert("Unauthorized access");
    window.location.href = "index1.html";
  }
});
